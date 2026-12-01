//! C: real alternating conversation history, folded in blocks into a head memo.

use super::{Layer, Report};
use crate::context::budget::Budget;
use crate::context::{clip, fit_latest};
use archilore_library::ChatMessage;
use serde_json::Value;

/// Messages exchanged per fold step. Folding happens in whole blocks so the
/// history prefix stays the same for several turns (§6.7).
const FOLD_BLOCK: usize = 8;

pub(crate) fn proposal_note(meta: &Value) -> Option<String> {
    let mut parts = Vec::new();
    let names = |key: &str, field: &str| -> Vec<String> {
        meta[key]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter_map(|p| {
                        p.get("payload")
                            .and_then(|inner| inner.get(field))
                            .or_else(|| p.get(field))
                            .and_then(Value::as_str)
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(str::to_string)
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    for (key, field, label) in [
        ("proposals", "name", "人物"),
        ("locationProposals", "name", "地点"),
        ("entryProposals", "name", "设定条目"),
        ("foreshadowingProposals", "description", "伏笔"),
        ("outlineDeletions", "title", "删除章节"),
    ] {
        let found = names(key, field);
        if !found.is_empty() {
            parts.push(format!("{label} {}", found.join("、")));
        }
    }
    if let Some(states) = meta["stateProposals"].as_array() {
        let items: Vec<String> = states
            .iter()
            .filter_map(|p| {
                let inner = p.get("payload").unwrap_or(p);
                let subject = inner["subjectName"]
                    .as_str()
                    .or_else(|| inner["subject"].as_str())
                    .map(str::trim)
                    .unwrap_or("");
                let aspect = inner["aspect"].as_str().map(str::trim).unwrap_or("");
                let value = inner["value"].as_str().map(str::trim).unwrap_or("");
                match (subject.is_empty(), aspect.is_empty(), value.is_empty()) {
                    (false, false, false) => Some(format!("{subject}·{aspect}→{value}")),
                    (false, false, true) => Some(format!("{subject}·{aspect}")),
                    (false, true, false) => Some(format!("{subject}→{value}")),
                    (false, true, true) => Some(subject.to_string()),
                    _ => None,
                }
            })
            .collect();
        if !items.is_empty() {
            parts.push(format!("状态变化 {}", items.join("、")));
        }
    }
    if let Some(changes) = meta["outlineChanges"].as_array() {
        let mut titles = Vec::new();
        for p in changes {
            let inner = p.get("payload").unwrap_or(p);
            if let Some(title) = inner["node"]["title"]
                .as_str()
                .or_else(|| inner["title"].as_str())
                .or_else(|| inner["currentTitle"].as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                titles.push(title.to_string());
            } else if let Some(chapters) = inner["chapters"].as_array() {
                for ch in chapters {
                    if let Some(title) =
                        ch["title"].as_str().map(str::trim).filter(|s| !s.is_empty())
                    {
                        titles.push(title.to_string());
                    }
                }
            } else if let Some(summary) = inner["summary"]
                .as_str()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                titles.push(clip(summary, 40));
            }
        }
        if !titles.is_empty() {
            parts.push(format!("大纲调整 {}", titles.join("、")));
        }
    }
    (!parts.is_empty()).then(|| format!("（本轮提出待作者确认：{}）", parts.join("；")))
}

pub(crate) fn conversation(
    history: &[ChatMessage],
    session_summary: Option<&str>,
    budget: &Budget,
    cap: usize,
    report: &mut Report,
) -> Vec<(String, String)> {
    let mut turns: Vec<(String, String)> = Vec::new();
    for msg in history {
        if !matches!(msg.role.as_str(), "user" | "assistant") {
            continue;
        }
        let mut content = msg.content.trim().to_string();
        if msg.role == "assistant" {
            if let Some(note) = proposal_note(&msg.metadata) {
                content = if content.is_empty() {
                    note
                } else {
                    format!("{content}\n{note}")
                };
            }
        }
        if content.is_empty() {
            continue;
        }
        match turns.last_mut() {
            Some((role, text)) if *role == msg.role => {
                text.push_str("\n\n");
                text.push_str(&content);
            }
            _ => turns.push((msg.role.clone(), content)),
        }
    }
    if turns.is_empty() {
        return turns;
    }
    if turns[0].0 == "assistant" {
        turns.insert(0, ("user".into(), "（接续此前的对话）".into()));
    }
    if turns.last().is_some_and(|(role, _)| role == "user") {
        turns.push(("assistant".into(), "（上一轮没有完成回复）".into()));
    }
    let mut layer = Layer::new("C");
    let n = turns.len();
    let mut boundary = if n > 2 * FOLD_BLOCK {
        (n - FOLD_BLOCK) / FOLD_BLOCK * FOLD_BLOCK
    } else {
        0
    };
    let cost = |items: &[(String, String)]| {
        items
            .iter()
            .map(|(_, c)| budget.tokens(c) + 4)
            .sum::<usize>()
    };
    let verbatim_cap = if boundary == 0 && cost(&turns) <= cap {
        cap
    } else {
        cap * 3 / 4
    };
    while boundary + 2 < n && cost(&turns[boundary..]) > verbatim_cap {
        boundary += 2;
    }
    let mut tail: Vec<(String, String)> = turns[boundary..].to_vec();
    if cost(&tail) > verbatim_cap {
        let each = verbatim_cap / tail.len().max(1);
        for (_, content) in tail.iter_mut() {
            if budget.tokens(content) > each {
                *content = format!(
                    "（较早部分略）{}",
                    fit_latest(content, each.saturating_sub(8))
                );
            }
        }
        report.note("最近的对话太长，只带了结尾部分");
    }
    if boundary > 0 {
        let anchor = clip(&turns[0].1, 300);
        let lines: Vec<String> = turns[1..boundary]
            .iter()
            .map(|(role, c)| {
                format!(
                    "- {}：{}",
                    if role == "user" { "作者" } else { "伴写" },
                    clip(c, 80)
                )
            })
            .collect();
        let memo_cap = (budget.input / 40).clamp(200, 1500);
        let mut used = 0;
        let mut kept: Vec<&String> = Vec::new();
        for line in lines.iter().rev() {
            let cost = budget.tokens(line) + 1;
            if used + cost > memo_cap {
                break;
            }
            used += cost;
            kept.push(line);
        }
        kept.reverse();
        let memo_lines = kept
            .iter()
            .map(|l| l.as_str())
            .collect::<Vec<_>>()
            .join("\n");
        let mut memo_parts = vec![format!("作者最初的诉求：{anchor}")];
        if let Some(summary) = session_summary.map(str::trim).filter(|s| !s.is_empty()) {
            memo_parts.push(format!("会话小结：{}", clip(summary, 500)));
        }
        if !memo_lines.is_empty() {
            memo_parts.push(memo_lines);
        }
        let memo = format!("【此前协商备忘】\n{}", memo_parts.join("\n"));
        let first = &mut tail[0];
        first.1 = format!("{memo}\n\n{}", first.1);
        layer.drop(
            "message",
            None,
            format!("较早的 {boundary} 条消息"),
            "已折叠为备忘",
        );
        report.note("较早的协商已折叠为备忘");
    }
    layer.take("message", None, format!("最近 {} 条消息", tail.len()));
    layer.estimated_tokens = cost(&tail);
    report.layers.push(layer);
    tail
}

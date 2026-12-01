//! M0: earlier chapters whole (short books) or volume/chapter summaries.

use super::{fill, section, Layer, Report};
use crate::context::budget::Budget;
use crate::context::clip;
use crate::context::render;
use crate::context::sources::{is_prose, Material};

pub(crate) fn story_memory(
    m: &Material,
    budget: &Budget,
    level: u8,
    cap: usize,
    short: bool,
    report: &mut Report,
) -> Option<String> {
    let mut layer = Layer::new("M0");
    if short {
        let chapters = m.previous_prose.as_ref()?;
        if chapters.is_empty() {
            return None;
        }
        let body = chapters
            .iter()
            .map(|(title, text)| {
                layer.take("chapter_text", None, title.clone());
                format!("## {title}\n{text}")
            })
            .collect::<Vec<_>>()
            .join("\n\n");
        let text = section("前文", &body);
        layer.estimated_tokens = budget.tokens(&text);
        report.layers.push(layer);
        return Some(text);
    }
    if m.node_index.is_none() {
        return outline_overview(m, budget, cap, report);
    }
    let mut parts = Vec::new();
    if let Some(volume) = m
        .node()
        .and_then(|n| n.parent_id.as_deref())
        .and_then(|p| m.order.iter().find(|n| n.id == p))
    {
        let mut line = format!("当前卷：{}", volume.title);
        match &m.volume_summary {
            Some(summary) if level < 4 => line.push_str(&format!("。{}", clip(summary, 300))),
            _ if !volume.synopsis.trim().is_empty() => {
                line.push_str(&format!("。{}", clip(&volume.synopsis, 120)))
            }
            _ => {}
        }
        parts.insert(0, line);
    }
    if !m.volumes.is_empty() && level < 5 {
        let lines: Vec<String> = m
            .volumes
            .iter()
            .map(|v| {
                let text = if level >= 2 {
                    render::brief(&v.text)
                } else {
                    clip(&v.text, 160)
                };
                format!("{}：{text}", v.title)
            })
            .collect();
        let room = cap / 3;
        let (kept, left) = fill(budget, room, lines);
        if !left.is_empty() {
            report.note(format!("更早的 {} 卷摘要没带上", left.len()));
        }
        for v in m.volumes.iter().take(kept.len()) {
            layer.take("volume", None, v.title.clone());
        }
        if !kept.is_empty() {
            parts.insert(0, format!("已完成的卷：\n{}", kept.join("\n")));
        }
    }
    if m.summaries.is_empty() {
        if m.unsummarized > 0 {
            report.note("前情尚未整理：前面的章节还没有摘要");
        }
    } else if cap > 0 {
        let (limit, full_recent) = match level {
            0 | 1 => (usize::MAX, 5),
            2 | 3 => (30, 0),
            _ => (3, 0),
        };
        let mut used = parts.iter().map(|p| budget.tokens(p)).sum::<usize>();
        let mut kept = Vec::new();
        let mut briefs = false;
        for (age, s) in m.summaries.iter().rev().take(limit).enumerate() {
            let short_form = age >= full_recent;
            briefs |= short_form;
            let line = format!(
                "{}：{}",
                s.title,
                if short_form {
                    if s.brief.is_empty() {
                        render::brief(&s.text)
                    } else {
                        s.brief.clone()
                    }
                } else {
                    s.text.clone()
                }
            );
            let cost = budget.tokens(&line) + 1;
            if used + cost > cap {
                break;
            }
            used += cost;
            layer.take("summary", None, s.title.clone());
            kept.push(line);
        }
        kept.reverse();
        let missing = m.summaries.len() - kept.len();
        if missing > 0 {
            report.note(format!(
                "前情带了最近 {} 章的摘要，更早的 {missing} 章没带上",
                kept.len()
            ));
            layer.drop("summary", None, format!("更早的 {missing} 章"), "预算");
        }
        if level >= 2 && briefs && !kept.is_empty() {
            report.note("前情改用了简短摘要");
        }
        if !kept.is_empty() {
            parts.push(kept.join("\n"));
        }
    }
    if parts.is_empty() {
        return None;
    }
    let text = section("前情", &parts.join("\n"));
    layer.estimated_tokens = budget.tokens(&text);
    report.layers.push(layer);
    Some(text)
}

/// Without an open chapter (or in Plan/Expand mode): the outline as titles and synopses.
pub(crate) fn outline_overview(
    m: &Material,
    budget: &Budget,
    cap: usize,
    report: &mut Report,
) -> Option<String> {
    if m.order.is_empty() || cap == 0 {
        return None;
    }
    let mut layer = Layer::new("M0");
    let lines: Vec<String> = m
        .order
        .iter()
        .map(|n| {
            let indent = if is_prose(n) && n.parent_id.is_some() {
                "  "
            } else {
                ""
            };
            let mut line = format!("{indent}- {}", n.title);
            if !is_prose(n) {
                line.push_str(&format!("（id：{}）", n.id));
            }
            if !n.synopsis.trim().is_empty() {
                line.push_str(&format!("：{}", clip(&n.synopsis, 60)));
            }
            line
        })
        .collect();
    let total = lines.len();
    let (kept, left) = fill(budget, cap, lines);
    if !left.is_empty() {
        report.note(format!("大纲只带了前 {} 项", total - left.len()));
    }
    layer.take("outline", None, format!("{} 项", kept.len()));
    let text = section("大纲", &kept.join("\n"));
    layer.estimated_tokens = budget.tokens(&text);
    report.layers.push(layer);
    Some(text)
}

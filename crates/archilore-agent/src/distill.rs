//! Distill a finalized chapter (AI_DESIGN.md §9.6): a summary and a short
//! form are written directly (derived data with a source hash); changes of
//! state, relationships and threads become proposals for the author; new
//! names go to 待确认. Long chapters are read in segments. Volume summaries
//! roll up from their chapters. `backfill` does the same for an imported
//! manuscript, summaries only.

use crate::chunked::segments;
use crate::context::{clip, estimate_tokens, fit, fit_latest};
use crate::ModelConfig;
use archilore_library::{Library, OutlineNode};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest as _, Sha256};
use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::{AtomicBool, Ordering};

fn sha(text: &str) -> String {
    format!("{:x}", Sha256::digest(text.as_bytes()))
}

#[derive(Default, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
struct Extract {
    summary: String,
    brief: String,
    key_events: Vec<Value>,
    state_changes: Vec<StateChange>,
    threads: Vec<ThreadMove>,
    /// 本章出场或被提到的所有人名；哪些是新名字由代码对照资料判断
    people: Vec<String>,
}

#[derive(Default, Deserialize, Clone)]
#[serde(default)]
struct StateChange {
    subject: String,
    aspect: String,
    value: String,
    evidence: String,
}

#[derive(Default, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
struct ThreadMove {
    action: String,
    description: String,
    thread_id: String,
}

const CHAPTER_PROMPT: &str = "你在帮作者整理一章已定稿的正文。只依据正文，不补造正文以外的事实。只返回 JSON：{\"summary\":\"约 200 字的剧情摘要\",\"brief\":\"不超过 40 字的一句话\",\"keyEvents\":[{\"event\":\"\",\"storyTime\":\"\"}],\"stateChanges\":[{\"subject\":\"资料里的名字\",\"aspect\":\"所在/境界/伤病/持有/身份/已知/目标/与某人的关系\",\"value\":\"变化后的状态\",\"evidence\":\"引用原句\"}],\"threads\":[{\"action\":\"plant 或 payoff\",\"description\":\"\",\"threadId\":\"回收时填已知线索的 id\"}],\"people\":[\"本章出场或被提到的每个人名，资料里已有的也要列出\"]}。stateChanges 只写本章里真正发生变化的状态。people 用正文里的写法，不要合并或改写称呼。";

const MERGE_PROMPT: &str = "下面是同一章按顺序分段的摘要。合成一章的摘要，只返回 JSON：{\"summary\":\"约 200 字\",\"brief\":\"不超过 40 字\"}。";

const VOLUME_PROMPT: &str = "下面是一卷里各章的摘要，按顺序排列。合成这一卷的摘要：只依据这些摘要，不补造情节、伏笔或后续走向；卷还没写完时只写到最后一章为止。只返回 JSON：{\"summary\":\"写清这一卷的主线推进，最多 300 字，章数少时相应写短\",\"brief\":\"不超过 40 字\"}。";

/// What the model is told about the book: names it may use as subjects and
/// the open threads it may resolve.
fn known(
    lib: &Library,
    project: &str,
) -> Result<(String, HashMap<String, (String, String)>, Vec<String>), String> {
    let e = |e: archilore_library::LibraryError| e.to_string();
    let mut names = HashMap::new();
    let mut lines = Vec::new();
    for (kind, list) in [
        ("character", lib.list_characters(project).map_err(e)?),
        ("location", lib.list_locations(project).map_err(e)?),
        ("entry", lib.list_entries(project).map_err(e)?),
    ] {
        for item in list {
            if item["contextMode"] == "never" {
                continue;
            }
            let id = item["id"].as_str().unwrap_or("").to_string();
            let name = item["name"].as_str().unwrap_or("").trim().to_string();
            if name.is_empty() {
                continue;
            }
            lines.push(format!("- {name}"));
            names.insert(name.to_lowercase(), (kind.to_string(), id.clone()));
            for alias in item["aliases"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
            {
                names.insert(alias.trim().to_lowercase(), (kind.to_string(), id.clone()));
            }
        }
    }
    let mut threads = Vec::new();
    let mut open = Vec::new();
    for hook in lib.list_hooks(project).map_err(e)? {
        if hook["status"] == "resolved" || hook["status"] == "abandoned" {
            continue;
        }
        let id = hook["id"].as_str().unwrap_or("").to_string();
        threads.push(format!(
            "- {id}：{}：{}",
            hook["title"].as_str().unwrap_or(""),
            clip(hook["content"].as_str().unwrap_or(""), 60)
        ));
        open.push(id);
    }
    let text = format!(
        "【已知人物与设定】\n{}\n\n【未回收线索】\n{}",
        clip(&lines.join("\n"), 3000),
        if threads.is_empty() {
            "（无）".into()
        } else {
            threads.join("\n")
        }
    );
    Ok((text, names, open))
}

/// Per-request text budget for one segment.
fn segment_budget(lib: &Library, model: &ModelConfig) -> usize {
    crate::context::one_shot_input(lib.data_root(), &model.provider, &model.model)
        .saturating_sub(2500)
        .clamp(1500, 16000)
}

async fn extract(
    lib: &Library,
    model: &ModelConfig,
    context: &str,
    title: &str,
    text: &str,
) -> Result<Extract, String> {
    let parts = segments(text, segment_budget(lib, model));
    let total = parts.len();
    let mut merged = Extract::default();
    let mut partial_summaries = Vec::new();
    let mut states: BTreeMap<(String, String), StateChange> = BTreeMap::new();
    for (i, part) in parts.iter().enumerate() {
        let label = if total > 1 {
            format!("【本章：{title}（第 {}/{total} 段）】", i + 1)
        } else {
            format!("【本章：{title}】")
        };
        let value = model
            .json(CHAPTER_PROMPT, &format!("{context}\n\n{label}\n{part}"))
            .await?;
        let piece: Extract =
            serde_json::from_value(value).map_err(|e| format!("整理结果格式无效：{e}"))?;
        partial_summaries.push(piece.summary.clone());
        merged.key_events.extend(piece.key_events);
        for change in piece.state_changes {
            states.insert(
                (
                    change.subject.trim().to_lowercase(),
                    change.aspect.trim().to_string(),
                ),
                change,
            );
        }
        for thread in piece.threads {
            if !merged.threads.iter().any(|t| {
                t.action == thread.action
                    && (t.description == thread.description
                        || (!t.thread_id.is_empty() && t.thread_id == thread.thread_id))
            }) {
                merged.threads.push(thread);
            }
        }
        for name in piece.people {
            if !merged.people.contains(&name) {
                merged.people.push(name);
            }
        }
        if total == 1 {
            merged.summary = piece.summary;
            merged.brief = piece.brief;
        }
    }
    merged.state_changes = states.into_values().collect();
    if total > 1 {
        let value = model
            .json(
                MERGE_PROMPT,
                &partial_summaries
                    .iter()
                    .enumerate()
                    .map(|(i, s)| format!("第 {} 段：{s}", i + 1))
                    .collect::<Vec<_>>()
                    .join("\n"),
            )
            .await?;
        merged.summary = value["summary"].as_str().unwrap_or("").to_string();
        merged.brief = value["brief"].as_str().unwrap_or("").to_string();
    }
    if merged.summary.trim().is_empty() {
        return Err("模型没有给出摘要".into());
    }
    Ok(merged)
}

/// Offline summary: the chapter's first and last sentences, labelled.
fn offline_summary(text: &str) -> Extract {
    let head = fit(text, 80);
    let tail = fit_latest(text, 80);
    let summary = if estimate_tokens(text) <= 160 {
        text.trim().to_string()
    } else {
        format!("开头：{}……结尾：{}", head.trim(), tail.trim())
    };
    Extract {
        brief: clip(&summary, 40),
        summary,
        ..Default::default()
    }
}

pub struct DistillOptions {
    /// Turn state and thread changes into proposals (off for backfill).
    pub proposals: bool,
}

/// Distill one chapter. Returns a small report.
pub async fn distill_chapter(
    lib: &Library,
    project: &str,
    node_id: &str,
    model: Result<ModelConfig, String>,
    options: DistillOptions,
) -> Result<Value, String> {
    distill_chapter_inner(lib, project, node_id, model, options, true).await
}

async fn distill_chapter_inner(
    lib: &Library,
    project: &str,
    node_id: &str,
    model: Result<ModelConfig, String>,
    options: DistillOptions,
    allow_fallback: bool,
) -> Result<Value, String> {
    let e = |e: archilore_library::LibraryError| e.to_string();
    let node = lib.require_node(project, node_id).map_err(e)?;
    let text = lib.chapter_prose(project, node_id).map_err(e)?;
    if text.trim().is_empty() {
        return Ok(json!({"nodeId": node_id, "skipped": "empty"}));
    }
    let (context, names, open) = known(lib, project)?;
    let (extracted, fallback) = match &model {
        Ok(config) => match extract(lib, config, &context, &node.title, &text).await {
            Ok(found) => (found, false),
            Err(_) if allow_fallback => (offline_summary(&text), true),
            Err(err) => return Err(err),
        },
        Err(_) if allow_fallback => (offline_summary(&text), true),
        Err(err) => return Err(err.clone()),
    };
    // The text may have changed while the model was thinking.
    if lib.chapter_prose(project, node_id).map_err(e)? != text {
        return Ok(json!({"nodeId": node_id, "skipped": "changed"}));
    }
    let digest = json!({
        "summary": extracted.summary,
        "brief": extracted.brief,
        "source": if fallback { "offline_fallback" } else { "chapter_text" },
        "keyEvents": extracted.key_events,
        "characterStateChanges": [],
        "relationshipChanges": [],
    });
    // 离线兜底摘要不盖真实正文哈希，后续补摘要仍能识别并重跑
    let stored_hash = if fallback { String::new() } else { sha(&text) };
    lib.save_chapter_digest(project, node_id, &digest, &stored_hash)
        .map_err(e)?;

    let mut proposed = 0;
    let mut noted = 0;
    if options.proposals && !fallback {
        lib.discard_pending_proposals(project, "distill", node_id)
            .map_err(e)?;
        for change in &extracted.state_changes {
            let Some((kind, id)) = names.get(&change.subject.trim().to_lowercase()) else {
                continue;
            };
            if change.aspect.trim().is_empty() || change.value.trim().is_empty() {
                continue;
            }
            let payload = json!({
                "subjectKind": kind,
                "subjectId": id,
                "subjectName": change.subject.trim(),
                "nodeId": node_id,
                "nodeTitle": node.title,
                "aspect": change.aspect.trim(),
                "value": change.value.trim(),
                "evidence": clip(&change.evidence, 120),
            });
            lib.create_proposal(
                project,
                "state",
                &payload,
                "distill",
                Some(node_id),
                Some(node_id),
            )
            .map_err(e)?;
            proposed += 1;
        }
        for thread in &extracted.threads {
            let (kind, payload) = match thread.action.as_str() {
                "plant" if !thread.description.trim().is_empty() => (
                    "thread",
                    json!({"action": "plant", "nodeId": node_id, "description": thread.description.trim()}),
                ),
                "payoff" if open.contains(&thread.thread_id) => (
                    "thread",
                    json!({
                        "action": "payoff",
                        "nodeId": node_id,
                        "description": thread.description.trim(),
                        "linkedForeshadowId": thread.thread_id,
                    }),
                ),
                action @ ("advance" | "hint" | "resolve" | "drop")
                    if open.contains(&thread.thread_id) =>
                (
                    "thread_touch",
                    json!({
                        "threadId": thread.thread_id,
                        "nodeId": node_id,
                        "nodeTitle": node.title,
                        "kind": action,
                        "note": thread.description.trim(),
                    }),
                ),
                _ => continue,
            };
            lib.create_proposal(
                project,
                kind,
                &payload,
                "distill",
                Some(node_id),
                Some(node_id),
            )
            .map_err(e)?;
            proposed += 1;
        }
        // 新名字由代码对照资料判断：模型列出的出场人物与状态变化的主语，资料里没有的进待确认称呼
        let mut candidates: Vec<String> = Vec::new();
        for name in extracted
            .people
            .iter()
            .chain(extracted.state_changes.iter().map(|c| &c.subject))
        {
            let name = name.trim();
            if !name.is_empty() && !candidates.iter().any(|c| c == name) {
                candidates.push(name.to_string());
            }
        }
        for name in candidates.iter().take(12) {
            if names.contains_key(&name.trim().to_lowercase()) {
                continue;
            }
            let row = lib
                .note_mention(&json!({"projectId": project, "nodeId": node_id, "name": name.trim(), "note": "整理本章时发现的称呼"}))
                .map_err(e)?;
            if !row["mention"].is_null() {
                noted += 1;
            }
        }
    }
    let volume = roll_up_volume(lib, project, &node, model.as_ref().ok()).await?;
    Ok(
        json!({"nodeId": node_id, "usedFallback": fallback, "proposals": proposed, "newNames": noted, "volumeUpdated": volume}),
    )
}

/// When every chapter of the volume with prose has a summary and they
/// changed since the last roll-up, rewrite the volume summary.
async fn roll_up_volume(
    lib: &Library,
    project: &str,
    node: &OutlineNode,
    model: Option<&ModelConfig>,
) -> Result<bool, String> {
    let e = |e: archilore_library::LibraryError| e.to_string();
    let Some(parent) = node.parent_id.as_deref() else {
        return Ok(false);
    };
    let order = lib.reading_order(project).map_err(e)?;
    let Some(volume) = order
        .iter()
        .find(|n| n.id == parent && matches!(n.level.as_str(), "volume" | "part"))
    else {
        return Ok(false);
    };
    let summaries: HashMap<String, Value> = lib
        .rolling_summaries(project)
        .map_err(e)?
        .into_iter()
        .map(|s| (s["nodeId"].as_str().unwrap_or("").to_string(), s))
        .collect();
    let chapters: Vec<&OutlineNode> = order
        .iter()
        .filter(|n| n.parent_id.as_deref() == Some(parent) && n.word_count > 0)
        .collect();
    let mut lines = Vec::new();
    for chapter in &chapters {
        let Some(summary) = summaries.get(&chapter.id) else {
            return Ok(false);
        };
        lines.push(format!(
            "{}：{}",
            chapter.title,
            summary["summary"].as_str().unwrap_or("")
        ));
    }
    if lines.is_empty() {
        return Ok(false);
    }
    let joined = lines.join("\n");
    let child_hash = sha(&joined);
    if let Some(existing) = summaries.get(parent) {
        if existing["childHash"] == child_hash.as_str() || existing["source"] == "author" {
            return Ok(false);
        }
    }
    let digest = match model {
        Some(config) => config
            .json(
                VOLUME_PROMPT,
                &format!(
                    "【{}】\n{}",
                    volume.title,
                    fit(&joined, segment_budget(lib, config))
                ),
            )
            .await
            .ok()
            .filter(|v| v["summary"].as_str().is_some_and(|s| !s.trim().is_empty())),
        None => None,
    };
    let digest = digest.unwrap_or_else(|| {
        let briefs: Vec<String> = chapters
            .iter()
            .filter_map(|c| summaries.get(&c.id))
            .map(|s| s["brief"].as_str().unwrap_or("").to_string())
            .collect();
        json!({"summary": clip(&briefs.join(" "), 300), "brief": clip(briefs.last().map(String::as_str).unwrap_or(""), 40)})
    });
    lib.save_volume_digest(project, parent, &json!({"summary": digest["summary"], "brief": digest["brief"], "keyEvents": [], "characterStateChanges": [], "relationshipChanges": []}), &child_hash)
        .map_err(e)?;
    Ok(true)
}

/// Chapters whose summary is missing or older than their prose.
fn backfill_targets(lib: &Library, project: &str) -> Result<Vec<(OutlineNode, String)>, String> {
    let e = |e: archilore_library::LibraryError| e.to_string();
    let summaries: HashMap<String, Value> = lib
        .rolling_summaries(project)
        .map_err(e)?
        .into_iter()
        .map(|s| (s["nodeId"].as_str().unwrap_or("").to_string(), s))
        .collect();
    let mut out = Vec::new();
    for node in lib.reading_order(project).map_err(e)? {
        if matches!(node.level.as_str(), "volume" | "part") || node.word_count == 0 {
            continue;
        }
        let text = lib.chapter_prose(project, &node.id).map_err(e)?;
        if text.trim().is_empty() {
            continue;
        }
        let fresh = summaries.get(&node.id).is_some_and(|s| {
            s["source"] == "author"
                || (s["source"] != "offline_fallback"
                    && s["sourceHash"].as_str() == Some(sha(&text).as_str()))
        });
        if !fresh {
            out.push((node, text));
        }
    }
    Ok(out)
}

/// How many chapters need a summary and roughly how many tokens that reads.
pub fn backfill_estimate(lib: &Library, project: &str) -> Result<Value, String> {
    let targets = backfill_targets(lib, project)?;
    let tokens: usize = targets.iter().map(|(_, t)| estimate_tokens(t) + 800).sum();
    // 有摘要但正文改过的章节，界面说“摘要还没更新”，不说“没有摘要”
    let summarized: std::collections::HashSet<String> = lib
        .rolling_summaries(project)
        .map_err(|e| e.to_string())?
        .into_iter()
        .filter(|s| s["source"] != "offline_fallback")
        .filter_map(|s| s["nodeId"].as_str().map(str::to_string))
        .collect();
    let stale = targets.iter().filter(|(n, _)| summarized.contains(&n.id)).count();
    Ok(json!({
        "chapters": targets.len(),
        "missing": targets.len() - stale,
        "stale": stale,
        "estimatedTokens": tokens
    }))
}

/// Summarize every chapter that needs it, in reading order. Resumable:
/// finished chapters are skipped next time. Stops when `cancel` is set.
pub async fn backfill(
    lib: &Library,
    project: &str,
    model: Result<ModelConfig, String>,
    cancel: &AtomicBool,
    mut progress: impl FnMut(usize, usize, &str),
) -> Result<Value, String> {
    let config = model?;
    let targets = backfill_targets(lib, project)?;
    let total = targets.len();
    let mut done = 0;
    for (node, _) in &targets {
        if cancel.load(Ordering::SeqCst) {
            return Ok(json!({"done": done, "total": total, "cancelled": true}));
        }
        progress(done, total, &node.title);
        distill_chapter_inner(
            lib,
            project,
            &node.id,
            Ok(config.clone()),
            DistillOptions { proposals: false },
            false,
        )
        .await?;
        done += 1;
    }
    progress(done, total, "");
    Ok(json!({"done": done, "total": total, "cancelled": false}))
}

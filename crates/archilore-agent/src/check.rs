//! Chapter check (核对, AI_DESIGN.md §8): compare the chapter with the rules,
//! the cast's state as of this chapter and open threads. Long chapters are
//! checked in segments; the result is a list, the prose is never rewritten.

use crate::chunked::segments;
use crate::context::{build_reference_packet, plan_budget, Mode, PacketInput, Tier};
use crate::ModelConfig;
use archilore_library::Library;
use serde_json::{json, Value};

const CHECK_PROMPT: &str = "你在帮作者核对正文与已确认设定是否矛盾。只指出有证据的冲突，不评价文笔，不改写正文。只返回 JSON：{\"violations\":[{\"type\":\"axiom/character/geography/timeline/foreshadowing\",\"severity\":\"error/warning\",\"message\":\"哪里和什么设定冲突\",\"rule\":\"对应的规则或设定\",\"suggestion\":\"可以怎样改\",\"quote\":\"正文里的原句\"}]}。没有冲突时返回空数组。";

const TYPES: &[&str] = &[
    "axiom",
    "character",
    "geography",
    "timeline",
    "foreshadowing",
];

/// Rules, cards with state as of this chapter, earlier mentions and open
/// threads — without the chapter text itself, which is sent separately.
fn reference(
    lib: &Library,
    project: &str,
    node: Option<&str>,
    text: &str,
    model: &ModelConfig,
) -> Result<String, String> {
    let caps = archilore_models::model_caps(&model.provider, &model.model, None);
    let budget = plan_budget(caps, Tier::Standard, 4096, None, 0);
    let input = crate::context::one_shot_input(lib.data_root(), &model.provider, &model.model);
    let budget = budget.with_input(input / 3);
    // Everyone and everything the chapter names gets a card.
    let mut named = Vec::new();
    let e = |e: archilore_library::LibraryError| e.to_string();
    for item in lib
        .list_characters(project)
        .map_err(e)?
        .into_iter()
        .chain(lib.list_locations(project).map_err(e)?)
        .chain(lib.list_entries(project).map_err(e)?)
    {
        if item["contextMode"] == "never" {
            continue;
        }
        let mut names = vec![item["name"].as_str().unwrap_or("").to_string()];
        names.extend(
            item["aliases"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|a| a.as_str().map(str::to_string)),
        );
        if names
            .iter()
            .any(|n| n.chars().count() >= 2 && text.contains(n.as_str()))
        {
            if let Some(id) = item["id"].as_str() {
                named.push(id.to_string());
            }
        }
    }
    let packet = build_reference_packet(
        lib,
        &PacketInput {
            project_id: project,
            node_id: node,
            mode: Mode::Check,
            history: &[],
            request: "",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &named,
            draft_tail: None,
            tools: false,
            session_skills: &[],
        },
        &budget,
        0,
    )
    .map_err(|e| e.to_string())?;
    let mut material = Vec::new();
    if !packet.system.trim().is_empty() {
        material.push(packet.system);
    }
    if !packet.final_user.trim().is_empty() {
        material.push(packet.final_user);
    }
    Ok(material.join("\n\n"))
}

/// 把模型列出的一条疑点整理成固定字段。只要有说明就保留：小模型常写错类型、
/// 漏掉建议，整条丢掉会让作者以为“没有冲突”。
fn normalize(row: &Value) -> Option<Value> {
    let text = |k: &str| row[k].as_str().map(str::trim).unwrap_or("").to_string();
    let message = text("message");
    if message.is_empty() {
        return None;
    }
    let raw_type = text("type");
    let kind = if TYPES.contains(&raw_type.as_str()) {
        raw_type.as_str()
    } else {
        match raw_type.as_str() {
            t if t.contains("人物") || t.contains("角色") => "character",
            t if t.contains("地") => "geography",
            t if t.contains("时间") => "timeline",
            t if t.contains("伏笔") || t.contains("线索") => "foreshadowing",
            _ => "axiom",
        }
    };
    let severity = match text("severity").as_str() {
        "error" | "high" | "严重" | "错误" => "error",
        _ => "warning",
    };
    Some(json!({
        "type": kind,
        "severity": severity,
        "message": message,
        "rule": text("rule"),
        "suggestion": text("suggestion"),
        "quote": text("quote"),
    }))
}

/// Check one chapter. `node` gives "as of this chapter"; without it the
/// whole book's latest state is used.
pub async fn check_chapter(
    lib: &Library,
    project: &str,
    node: Option<&str>,
    text: &str,
    model: Result<ModelConfig, String>,
) -> Result<Value, String> {
    if text.trim().is_empty() {
        return Err("请提供待核对的正文".into());
    }
    let node = node.filter(|id| lib.require_node(project, id).is_ok());
    let fallback = |reason: String| -> Result<Value, String> {
        let mut result =
            archilore_narrative::audit_lore(lib, project, text).map_err(|e| e.to_string())?;
        result["fallbackReason"] = json!(reason);
        Ok(result)
    };
    let config = match model {
        Ok(config) => config,
        Err(reason) => return fallback(reason),
    };
    let reference = reference(lib, project, node, text, &config)?;
    let input = crate::context::one_shot_input(lib.data_root(), &config.provider, &config.model);
    let room = input
        .saturating_sub(crate::context::estimate_tokens(&reference) + 1500)
        .clamp(1500, 16000);
    let parts = segments(text, room);
    let total = parts.len();
    let mut violations: Vec<Value> = Vec::new();
    let mut completed_segments = 0usize;
    let mut partial_error: Option<String> = None;
    for (i, part) in parts.iter().enumerate() {
        let label = if total > 1 {
            format!("【待核对正文（第 {}/{total} 段）】", i + 1)
        } else {
            "【待核对正文】".to_string()
        };
        let value = match config
            .json(CHECK_PROMPT, &format!("{reference}\n\n{label}\n{part}"))
            .await
        {
            Ok(value) => value,
            Err(reason) => {
                if completed_segments == 0 {
                    return fallback(reason);
                }
                partial_error = Some(reason);
                break;
            }
        };
        let Some(rows) = value["violations"].as_array() else {
            if completed_segments == 0 {
                return fallback("核对结果格式无效".into());
            }
            partial_error = Some("后续分段核对结果格式无效".into());
            break;
        };
        completed_segments += 1;
        for row in rows.iter().filter_map(normalize) {
            let duplicate = violations.iter().any(|v| {
                v["message"] == row["message"]
                    || (!row["quote"].as_str().unwrap_or("").is_empty()
                        && v["type"] == row["type"]
                        && v["quote"] == row["quote"])
            });
            if !duplicate {
                violations.push(row);
            }
        }
    }
    let mut result = json!({
        "passed": violations.is_empty(),
        "violations": violations,
        "usedFallback": false,
        "segments": total,
        "completedSegments": completed_segments,
    });
    if let Some(err) = partial_error {
        result["partialError"] = json!(err);
    }
    Ok(result)
}

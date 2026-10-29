use crate::ModelConfig;
use archilore_library::Library;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Digest {
    summary: String,
    #[serde(default)]
    key_events: Vec<String>,
    #[serde(default)]
    character_state_changes: Vec<CharacterChange>,
    #[serde(default)]
    relationship_changes: Vec<RelationshipChange>,
    #[serde(default)]
    planted_foreshadowing: Vec<ForeshadowCandidate>,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct CharacterChange {
    character_name: String,
    change: String,
}
#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct RelationshipChange {
    source_name: String,
    target_name: String,
    change: String,
}
#[derive(Deserialize, Serialize)]
struct ForeshadowCandidate {
    description: String,
}

pub async fn metabolize_session(
    library: &Library,
    session_id: &str,
    model: Result<ModelConfig, String>,
) -> Result<Value, String> {
    let history = library.active_path(session_id).map_err(|e| e.to_string())?;
    let dialogue = history
        .iter()
        .filter(|m| ["user", "assistant"].contains(&m.role.as_str()))
        .map(|m| format!("{}: {}", m.role, m.content))
        .collect::<Vec<_>>()
        .join("\n\n");
    if dialogue.is_empty() {
        return Ok(json!({"success":true,"digest":null}));
    }
    let source_hash = {
        use sha2::{Digest as _, Sha256};
        format!("{:x}", Sha256::digest(dialogue.as_bytes()))
    };
    let extraction = match &model {
        Ok(model) if !dialogue.is_empty() => model.json(
            "将会话概括为剧情摘要，分清已确认事实与待采纳构思。仅返回 JSON：{summary:string,keyEvents:string[],characterStateChanges:[{characterName,change}],relationshipChanges:[{sourceName,targetName,change}],plantedForeshadowing:[{description}]}。人物、关系和伏笔只是候选，不会直接写入档案。",
            &summary_input(&dialogue, model),
        ).await.and_then(|value|serde_json::from_value::<Digest>(value).map_err(|e|e.to_string())),
        _ => Err("使用本地摘要".into()),
    };
    let (digest, fallback) = match extraction {
        Ok(digest) if !digest.summary.trim().is_empty() => (digest, false),
        _ => {
            let first = history
                .iter()
                .find(|m| m.role == "user")
                .map(|m| m.content.chars().take(80).collect::<String>())
                .unwrap_or_default();
            let last = history
                .iter()
                .rev()
                .find(|m| m.role == "assistant")
                .map(|m| crate::context::fit_latest(&m.content, 160))
                .unwrap_or_default();
            (
                Digest {
                    summary: if dialogue.is_empty() {
                        String::new()
                    } else {
                        format!("创作诉求：{first}。阶段性草稿：{last}")
                    },
                    key_events: if dialogue.is_empty() {
                        vec![]
                    } else {
                        vec!["完成本段剧情研讨与起草".into()]
                    },
                    ..Default::default()
                },
                true,
            )
        }
    };
    let mut value = serde_json::to_value(digest).map_err(|e| e.to_string())?;
    value["sessionId"] = json!(session_id);
    value["usedFallback"] = json!(fallback);
    let current = library.active_path(session_id).map_err(|e| e.to_string())?;
    if current.last().map(|m| (&m.id, &m.content, &m.metadata))
        != history.last().map(|m| (&m.id, &m.content, &m.metadata))
    {
        return Ok(json!({"success":false,"message":"会话已有新内容，将在下次结束时更新摘要"}));
    }
    library
        .save_session_digest(session_id, &value, &source_hash)
        .map_err(|e| e.to_string())?;
    Ok(json!({"success":true,"digest":value}))
}

pub async fn metabolize_chapter(
    library: &Library,
    project: &str,
    node: &str,
    model: Result<ModelConfig, String>,
) -> Result<(), String> {
    let text = library
        .load_blocks(project, node)
        .map_err(|e| e.to_string())?
        .iter()
        .filter(|b| b.block_type != "note")
        .map(|b| archilore_library::prose_text(&b.content))
        .collect::<Vec<_>>()
        .join("\n\n");
    if text.trim().is_empty() {
        return Ok(());
    }
    let extracted = match model {
        Ok(config) => config.json("提取已定稿章节的剧情与人物变化，只返回 JSON：{summary:string,keyEvents:string[],characterStateChanges:[{characterName,change}],relationshipChanges:[{sourceName,targetName,change}],plantedForeshadowing:[{description}]}。不补造正文以外的事实。", &summary_input(&text, &config)).await.and_then(|v|serde_json::from_value::<Digest>(v).map_err(|e|e.to_string())),
        Err(reason) => Err(reason),
    };
    let digest = extracted
        .ok()
        .filter(|d| !d.summary.trim().is_empty())
        .unwrap_or_else(|| Digest {
            summary: crate::context::fit_latest(&text, 240),
            ..Default::default()
        });
    let current = library
        .load_blocks(project, node)
        .map_err(|e| e.to_string())?
        .iter()
        .filter(|b| b.block_type != "note")
        .map(|b| archilore_library::prose_text(&b.content))
        .collect::<Vec<_>>()
        .join("\n\n");
    if current != text {
        return Ok(());
    }
    use sha2::{Digest as _, Sha256};
    let hash = format!("{:x}", Sha256::digest(text.as_bytes()));
    library
        .save_chapter_digest(
            project,
            node,
            &serde_json::to_value(digest).map_err(|e| e.to_string())?,
            &hash,
        )
        .map_err(|e| e.to_string())
}

fn summary_input(text: &str, model: &ModelConfig) -> String {
    let budget = archilore_models::model_limits(&model.provider, &model.model)
        .0
        .saturating_sub(1000)
        .min(16000);
    if crate::context::estimate_tokens(text) <= budget {
        return text.into();
    }
    format!(
        "{}\n\n[中间内容因预算省略；以末尾修正为准]\n\n{}",
        crate::context::fit(text, budget / 6),
        crate::context::fit_latest(text, budget * 5 / 6 - 40)
    )
}

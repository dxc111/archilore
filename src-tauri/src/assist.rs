//! One-shot authoring, de-AI, pacing, audit, and wizard commands.

use crate::commands::map_err;
use crate::creds::creds;
use crate::host;
use archilore_agent::{authoring, ModelConfig};
use archilore_narrative::{evaluate_chapter, lint_de_ai};
use serde_json::{json, Value};
use tauri::AppHandle;

fn lib(app: &AppHandle) -> Result<&'static std::sync::Arc<archilore_library::Library>, String> {
    host::library(app)
}

async fn complete_json(creds: &ModelConfig, system: &str, user: &str) -> Result<Value, String> {
    creds.json(system, user).await
}

fn chrono_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|item| item.as_millis() as i64)
        .unwrap_or(0)
}

#[tauri::command(rename_all = "camelCase")]
pub fn deai_lint(text: String) -> Value {
    lint_de_ai(&text)
}

#[tauri::command(rename_all = "camelCase")]
pub async fn deai_rewrite(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "deai", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub fn pacing_evaluate(
    chapter_id: String,
    chapter_title: String,
    order: i64,
    text: String,
) -> Value {
    evaluate_chapter(&chapter_id, &chapter_title, order, &text)
}

#[tauri::command(rename_all = "camelCase")]
pub fn pacing_analyze(app: AppHandle, project_id: String) -> Result<Value, String> {
    let library = lib(&app)?;
    let mut metrics = Vec::new();
    let mut order = 0i64;
    for node in library
        .reading_order(&project_id)
        .map_err(map_err)?
        .iter()
        .filter(|node| node.level != "volume")
    {
        order += 1;
        let text = library
            .chapter_prose(&project_id, &node.id)
            .map_err(map_err)?;
        metrics.push(evaluate_chapter(&node.id, &node.title, order, &text));
    }
    let avg = |key: &str| -> i64 {
        if metrics.is_empty() {
            return 0;
        }
        let sum: i64 = metrics
            .iter()
            .filter_map(|item| item.get(key).and_then(|v| v.as_i64()))
            .sum();
        sum / metrics.len() as i64
    };
    let mut warnings = Vec::new();
    if avg("hook") < 40 && !metrics.is_empty() {
        warnings.push(json!({
            "id": "weak-hook",
            "type": "weak_hook",
            "severity": "tip",
            "title": "章末悬念偏弱",
            "chapterIds": [],
            "chapterTitles": [],
            "message": "多数章节结尾没有留下追读的问题。",
            "suggestion": "在章末停在一个还没回答的动作或问题上。",
        }));
    }
    Ok(json!({
        "projectId": project_id,
        "generatedAt": chrono_now(),
        "chapterMetrics": metrics,
        "warnings": warnings,
        "overallAvgTension": avg("tension"),
        "overallAvgPayoff": avg("payoff"),
        "overallAvgHook": avg("hook"),
        "summary": "按本章用词估的节奏，不是模型逐句判读。",
    }))
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_generate(app: AppHandle, data: Value) -> Result<String, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    )?;
    archilore_agent::generate_once(lib(&app)?, &data, &config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_audit(
    app: AppHandle,
    project_id: String,
    text: String,
    node_id: Option<String>,
    provider: Option<String>,
    model_id: Option<String>,
) -> Result<Value, String> {
    let config = creds(&app, provider, model_id);
    archilore_agent::check_chapter(lib(&app)?, &project_id, node_id.as_deref(), &text, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_wizard(app: AppHandle, payload: Value) -> Result<Value, String> {
    if payload.get("draft").is_some() && payload.get("selection").is_some() {
        return lib(&app)?
            .commit_story_draft(
                &payload["draft"],
                &payload["selection"],
                payload.get("seriesId").and_then(|item| item.as_str()),
                payload.get("template").and_then(|item| item.as_str()),
            )
            .map_err(map_err);
    }
    let prompt = payload
        .get("prompt")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if prompt.is_empty() {
        return Err("请先写下要起草的那句话".into());
    }
    let creds = creds(
        &app,
        payload
            .get("provider")
            .and_then(|item| item.as_str())
            .map(str::to_string),
        payload
            .get("modelId")
            .and_then(|item| item.as_str())
            .map(str::to_string),
    )?;
    let short_story = payload.get("template").and_then(Value::as_str) == Some("short-story");
    let system = format!(
        "根据作者的故事想法起草开书方案。只返回一个 JSON 对象，不要写入，不要附加说明。形状：\
{{\"projectName\":\"书名\",\"axioms\":[{{\"title\":\"\",\"content\":\"\",\"category\":\"custom\"}}],\
\"protagonist\":{{\"name\":\"\",\"aliases\":[\"\"],\"summary\":\"\",\"appearance\":\"\",\"visualAnchorPrompt\":\"英文外观描述\",\
\"personality\":[\"\"],\"backstory\":\"\",\"motivation\":\"\",\"abilities\":[{{\"name\":\"\",\"description\":\"\"}}]}},\
\"outline\":{{\"volumeTitle\":\"第一卷\",\"chapters\":[{{\"title\":\"\",\"synopsis\":\"\"}}]}}}}\n\
要求：category 只能是 power、physics、geography、society、history、constraint、custom 之一；规则 2–4 条；\
数组里不要放空字符串，没有就留空数组；{}每章梗概 40–80 字。",
        if short_story {
            "这是短篇故事，章节 3–5 章；"
        } else {
            "这是长篇小说的第一卷，章节 8–12 章；"
        }
    );
    let draft = complete_json(&creds, &system, &prompt).await?;
    archilore_library::validate_story_draft(&draft).map_err(map_err)?;
    Ok(json!({ "draft": draft }))
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_branding(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "branding", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_chapter_titles(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "titles", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_character(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "character", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_location(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "location", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_axiom(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "axiom", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_extract(app: AppHandle, data: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        data.get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        data.get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "extract", data, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn agent_names(app: AppHandle, payload: Value) -> Result<Value, String> {
    let config = creds(
        &app,
        payload
            .get("provider")
            .and_then(Value::as_str)
            .map(str::to_string),
        payload
            .get("modelId")
            .and_then(Value::as_str)
            .map(str::to_string),
    );
    authoring(lib(&app)?, "names", payload, config).await
}

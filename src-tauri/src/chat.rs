//! Chat proposal acceptance, session digest, resume, and remote model list commands.

use crate::commands::map_err;
use crate::creds::{background_creds, creds};
use crate::host;
use archilore_agent::{run_turn, TurnRequest};
use archilore_models::{default_base_url, fetch_remote_models};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};

fn lib(app: &AppHandle) -> Result<&'static std::sync::Arc<archilore_library::Library>, String> {
    host::library(app)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_accept_character(
    app: AppHandle,
    project_id: String,
    proposal: Value,
) -> Result<Value, String> {
    lib(&app)?
        .accept_character_proposal(&project_id, &proposal)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_accept_location(
    app: AppHandle,
    project_id: String,
    proposal: Value,
) -> Result<Value, String> {
    lib(&app)?
        .accept_location_proposal(&project_id, &proposal)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_accept_foreshadowing(
    app: AppHandle,
    project_id: String,
    proposal: Value,
) -> Result<Value, String> {
    lib(&app)?
        .accept_foreshadowing(&project_id, &proposal)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_accept_outline_deletion(
    app: AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Value, String> {
    lib(&app)?
        .accept_outline_deletion(&project_id, &node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub async fn chat_metabolize(app: AppHandle, session_id: String) -> Result<Value, String> {
    let history = lib(&app)?.active_path(&session_id).map_err(map_err)?;
    let last_turn = history
        .iter()
        .rev()
        .find(|m| m.role == "assistant")
        .map(|m| &m.metadata["turn"]);
    // 切换会话时由界面在后台调用，作者没有发请求：不读钥匙串。
    // 本次启动还没用过这家模型，说明会话这次没有新内容，保留原来的备忘。
    let config = match background_creds(
        &app,
        last_turn
            .and_then(|t| t["provider"].as_str())
            .map(str::to_string),
        last_turn
            .and_then(|t| t["modelId"].as_str())
            .map(str::to_string),
    ) {
        Ok(Some(config)) => Ok(config),
        Ok(None) => return Ok(json!({"success": true, "digest": null, "skipped": true})),
        Err(reason) => Err(reason),
    };
    archilore_agent::metabolize_session(lib(&app)?, &session_id, config).await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn chat_resume(app: AppHandle, data: Value) -> Result<Value, String> {
    let session_id = data
        .get("sessionId")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_string();
    let message_id = data
        .get("messageId")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_string();
    let project_id = data
        .get("projectId")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_string();
    let provider = data
        .get("provider")
        .and_then(|item| item.as_str())
        .map(str::to_string);
    let model_id = data
        .get("modelId")
        .and_then(|item| item.as_str())
        .map(str::to_string);
    let creds = creds(&app, provider, model_id)?;

    let app_emit = app.clone();
    run_turn(
        lib(&app)?.clone(),
        TurnRequest {
            session_id,
            project_id,
            prompt: String::new(),
            active_node_id: data
                .get("activeNodeId")
                .and_then(Value::as_str)
                .map(str::to_string),
            resume_message_id: Some(message_id),
            provider: creds.provider,
            model_id: creds.model,
            api_key: creds.key,
            base_url: creds.base,
            ..Default::default()
        },
        move |event| {
            let _ = app_emit.emit(crate::CHAT_STREAM, event);
        },
    )
    .await
}

#[tauri::command(rename_all = "camelCase")]
pub async fn byok_fetch_models(
    app: AppHandle,
    provider: String,
    api_key: Option<String>,
    base_url: Option<String>,
) -> Result<Vec<Value>, String> {
    let root = host::data_root(&app)?.clone();
    let meta = archilore_secrets::get_meta(&root, &provider).map_err(map_err)?;
    let models = fetch_remote_models(
        &provider,
        api_key.as_deref(),
        base_url.as_deref().or(meta.base_url.as_deref()),
    )
    .await
    .map_err(map_err)?;
    let models = serde_json::to_value(models).map_err(map_err)?;
    let base = base_url
        .or(meta.base_url)
        .unwrap_or_else(|| default_base_url(&provider));
    lib(&app)?
        .set_setting(
            &format!(
                "models:{}",
                archilore_secrets::normalize_provider(&provider)
            ),
            &json!({"baseUrl":base,"models":models}),
        )
        .map_err(map_err)?;
    Ok(models.as_array().cloned().unwrap_or_default())
}

#[tauri::command(rename_all = "camelCase")]
pub fn byok_get_models(app: AppHandle, provider: String) -> Result<Vec<Value>, String> {
    let norm = archilore_secrets::normalize_provider(&provider);
    let meta = archilore_secrets::get_meta(host::data_root(&app)?, &norm).map_err(map_err)?;
    let base = meta.base_url.unwrap_or_else(|| default_base_url(&norm));
    let cached = lib(&app)?
        .get_setting(&format!("models:{norm}"))
        .map_err(map_err)?;
    Ok(if cached["baseUrl"].as_str() == Some(&base) {
        cached["models"].as_array().cloned().unwrap_or_default()
    } else {
        Vec::new()
    })
}

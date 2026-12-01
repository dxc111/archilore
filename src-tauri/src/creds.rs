//! Shared model credential helpers for Tauri commands.

use crate::commands::{default_model, map_err};
use crate::host;
use archilore_agent::ModelConfig;
use archilore_models::default_base_url;
use serde_json::{json, Value};
use tauri::AppHandle;

/// Settings key for the model the author last used in the co-writer.
pub(crate) const ACTIVE_MODEL: &str = "ai.activeModel";

/// Remember the model the author picked, so background work (chapter
/// summaries, session memos) uses it instead of a fixed vendor.
pub(crate) fn remember_model(app: &AppHandle, provider: &str, model_id: &str) {
    if let Ok(lib) = host::library(app) {
        let _ = lib.set_setting(
            ACTIVE_MODEL,
            &json!({"provider": provider, "modelId": model_id}),
        );
    }
}

/// Credentials for a model call. Without an explicit provider, the model the
/// author last used in the co-writer is chosen.
pub(crate) fn creds(
    app: &AppHandle,
    provider: Option<String>,
    model_id: Option<String>,
) -> Result<ModelConfig, String> {
    creds_from(app, provider, model_id, |provider| {
        archilore_secrets::get_api_key(provider).map_err(map_err)
    })
}

/// 后台整理用：只取本次启动已经读过的密钥，不读钥匙串，所以不会弹出系统授权。
/// 作者这次还没用过这家模型时返回 `Ok(None)`，调用方跳过这次整理。
pub(crate) fn background_creds(
    app: &AppHandle,
    provider: Option<String>,
    model_id: Option<String>,
) -> Result<Option<ModelConfig>, String> {
    let mut unread = false;
    let config = creds_from(app, provider, model_id, |provider| {
        let cached = archilore_secrets::cached_api_key(provider);
        unread = cached.is_none();
        Ok(cached.flatten())
    });
    if unread {
        return Ok(None);
    }
    config.map(Some)
}

fn creds_from(
    app: &AppHandle,
    provider: Option<String>,
    model_id: Option<String>,
    mut read_key: impl FnMut(&str) -> Result<Option<String>, String>,
) -> Result<ModelConfig, String> {
    let active = host::library(app)?
        .get_setting(ACTIVE_MODEL)
        .unwrap_or(Value::Null);
    let active_provider = active["provider"].as_str().map(str::to_string);
    let explicit = provider.is_some();
    let provider = archilore_secrets::normalize_provider(
        provider
            .or(active_provider.clone())
            .as_deref()
            .unwrap_or("openai"),
    );
    let model_id = model_id.or_else(|| {
        (!explicit || active_provider.as_deref() == Some(provider.as_str()))
            .then(|| active["modelId"].as_str().map(str::to_string))
            .flatten()
    });
    let root = host::data_root(app)?.clone();
    let meta = archilore_secrets::get_meta(&root, &provider).map_err(map_err)?;
    let key = read_key(&provider)?.unwrap_or_default();
    if key.is_empty() && provider != "custom" && provider != "ollama" {
        return Err("未保存 API Key，请先在设置里测试并保存".into());
    }
    let model = model_id
        .or(meta.default_model)
        .unwrap_or_else(|| default_model(&provider).into());
    let base = meta.base_url.unwrap_or_else(|| default_base_url(&provider));
    Ok(ModelConfig {
        provider,
        model,
        key,
        base,
    })
}

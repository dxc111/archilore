//! Author-path commands: lore, import, export, dialogs, and confirmed drafts.

use crate::commands::{default_model, map_err};
use crate::host;
use archilore_agent::{authoring, run_turn, ModelConfig, TurnRequest};
use archilore_library::{analyze_txt_file, export_manuscript};
use archilore_models::{default_base_url, fetch_remote_models};
use archilore_narrative::{evaluate_chapter, lint_de_ai};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn lib(app: &AppHandle) -> Result<&'static std::sync::Arc<archilore_library::Library>, String> {
    host::library(app)
}

/// Settings key for the model the author last used in the co-writer.
pub(crate) const ACTIVE_MODEL: &str = "ai.activeModel";

/// Remember the model the author picked, so background work (chapter
/// summaries, session memos) uses it instead of a fixed vendor.
pub(crate) fn remember_model(app: &AppHandle, provider: &str, model_id: &str) {
    if let Ok(lib) = lib(app) {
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
    let active = lib(app)?.get_setting(ACTIVE_MODEL).unwrap_or(Value::Null);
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

async fn complete_json(creds: &ModelConfig, system: &str, user: &str) -> Result<Value, String> {
    creds.json(system, user).await
}

#[tauri::command(rename_all = "camelCase")]
pub fn character_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_characters(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn character_create(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.create_character(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn character_update(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.update_character(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn character_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_character(&id)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn character_search(
    app: AppHandle,
    project_id: String,
    query: String,
) -> Result<Vec<Value>, String> {
    lib(&app)?
        .search_characters(&project_id, &query)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn character_toggle_scope(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?.toggle_character_scope(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn location_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_locations(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn location_create(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.create_location(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn location_update(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.update_location(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn location_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_location(&id)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn location_toggle_scope(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?.toggle_location_scope(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn relationship_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_relationships(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn axiom_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_axioms(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn axiom_create(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.create_axiom(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn axiom_update(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.update_axiom(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn axiom_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_axiom(&id)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn axiom_toggle_scope(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?.toggle_axiom_scope(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn hook_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_hooks(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn hook_create(app: AppHandle, input: Value) -> Result<Value, String> {
    lib(&app)?.create_hook(input).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn hook_update(app: AppHandle, input: Value) -> Result<Value, String> {
    lib(&app)?
        .update_hook(input)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn hook_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_hook(&id)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn hook_add_breadcrumb(
    app: AppHandle,
    id: String,
    node_id: String,
    note: String,
) -> Result<Value, String> {
    lib(&app)?
        .add_hook_breadcrumb(&id, &node_id, &note)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn hook_resolve(
    app: AppHandle,
    id: String,
    resolved_node_id: String,
    notes: Option<String>,
) -> Result<Value, String> {
    lib(&app)?
        .resolve_hook(&id, &resolved_node_id, notes.as_deref())
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn mention_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_mentions(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn mention_dismiss(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .dismiss_mention(&id)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn mention_note(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.note_mention(&data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn app_setting_get(app: AppHandle, key: String) -> Result<Value, String> {
    lib(&app)?.get_setting(&key).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn app_setting_set(app: AppHandle, key: String, value: Value) -> Result<Value, String> {
    lib(&app)?
        .set_setting(&key, &value)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn import_txt_analyze(file_path: String) -> Result<Value, String> {
    analyze_txt_file(&file_path).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn import_txt_execute(app: AppHandle, options: Value) -> Result<Value, String> {
    lib(&app)?
        .import_txt(&options)
        .map(|project| json!(project))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn export_start(app: AppHandle, options: Value) -> Result<Value, String> {
    let project_id = options
        .get("projectId")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_string();
    let output = options
        .get("outputPath")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_string();
    if project_id.is_empty() || output.is_empty() {
        return Err("请选择保存位置".into());
    }
    let format = options
        .get("format")
        .and_then(|item| item.as_str())
        .unwrap_or("epub");
    let author = options
        .get("author")
        .and_then(|item| item.as_str())
        .unwrap_or("佚名");
    export_manuscript(lib(&app)?, &project_id, format, &output, author).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn export_reveal(app: AppHandle, path: String) -> Result<(), String> {
    let file = std::path::Path::new(&path);
    if !file.is_file() {
        return Err("找不到导出的文件，文件可能已移动。请重新导出。".into());
    }
    app.opener()
        .reveal_item_in_dir(file)
        .map_err(|err| err.to_string())
}

#[tauri::command(rename_all = "camelCase")]
pub fn vault_get(app: AppHandle) -> Result<String, String> {
    lib(&app)?.resolve_vault_path().map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub async fn vault_set(
    app: AppHandle,
    path: Option<String>,
) -> Result<Option<String>, String> {
    let chosen = if let Some(path) = path.filter(|item| !item.trim().is_empty()) {
        path
    } else {
        let (tx, rx) = std::sync::mpsc::channel();
        app.dialog()
            .file()
            .set_title("选择导出文件夹")
            .pick_folder(move |picked| {
                let _ = tx.send(picked);
            });
        let picked = tauri::async_runtime::spawn_blocking(move || rx.recv())
            .await
            .map_err(|err| err.to_string())?
            .map_err(|err| err.to_string())?;
        let Some(path) = path_string(picked) else {
            return Ok(None);
        };
        path
    };
    lib(&app)?
        .set_vault_path(&chosen)
        .map(Some)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn vault_reveal(app: AppHandle) -> Result<String, String> {
    let path = lib(&app)?.resolve_vault_path().map_err(map_err)?;
    app.opener()
        .reveal_item_in_dir(&path)
        .map_err(|err| err.to_string())?;
    Ok(path)
}

#[tauri::command(rename_all = "camelCase")]
pub fn vault_sync(app: AppHandle) -> Result<Value, String> {
    lib(&app)?.sync_vault().map_err(map_err)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DialogFilter {
    pub name: String,
    pub extensions: Vec<String>,
}

#[derive(serde::Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DialogOptions {
    pub title: Option<String>,
    pub default_path: Option<String>,
    pub filters: Option<Vec<DialogFilter>>,
    pub properties: Option<Vec<String>>,
}

fn apply_dialog(
    app: &AppHandle,
    options: DialogOptions,
) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
    let mut dialog = app.dialog().file();
    if let Some(title) = options.title {
        dialog = dialog.set_title(title);
    }
    if let Some(path) = options.default_path {
        let path = std::path::Path::new(&path);
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            dialog = dialog.set_directory(parent);
        }
        if let Some(name) = path.file_name() {
            dialog = dialog.set_file_name(name.to_string_lossy());
        }
    }
    if let Some(filters) = options.filters.filter(|filters| {
        !filters
            .iter()
            .any(|f| f.extensions.iter().any(|ext| ext == "*"))
    }) {
        for filter in filters {
            let exts: Vec<&str> = filter.extensions.iter().map(String::as_str).collect();
            dialog = dialog.add_filter(filter.name, &exts);
        }
    }
    dialog
}

fn path_string(path: Option<tauri_plugin_dialog::FilePath>) -> Option<String> {
    path.and_then(|path| {
        path.into_path()
            .ok()
            .map(|item| item.display().to_string())
            .filter(|item| !item.is_empty())
    })
}

#[tauri::command]
pub async fn dialog_open_file(
    app: AppHandle,
    options: Option<DialogOptions>,
) -> Result<Option<Vec<String>>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let options = options.unwrap_or_default();
    let properties = options.properties.clone().unwrap_or_default();
    let dialog = apply_dialog(&app, options);
    if properties.iter().any(|p| p == "openDirectory") {
        dialog.pick_folder(move |path| {
            let _ = tx.send(path.map(|p| vec![p]));
        });
    } else if properties.iter().any(|p| p == "multiSelections") {
        dialog.pick_files(move |paths| {
            let _ = tx.send(paths);
        });
    } else {
        dialog.pick_file(move |path| {
            let _ = tx.send(path.map(|p| vec![p]));
        });
    }
    let picked = tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())?;
    picked
        .map(|paths| {
            paths
                .into_iter()
                .map(|path| {
                    path.into_path()
                        .map(|p| p.display().to_string())
                        .map_err(|e| e.to_string())
                })
                .collect()
        })
        .transpose()
}

#[tauri::command]
pub async fn dialog_save_file(
    app: AppHandle,
    options: Option<DialogOptions>,
) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    apply_dialog(&app, options.unwrap_or_default()).save_file(move |path| {
        let _ = tx.send(path);
    });
    let picked = tauri::async_runtime::spawn_blocking(move || rx.recv())
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())?;
    Ok(path_string(picked))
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
            "title": "章末钩子偏弱",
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

fn chrono_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|item| item.as_millis() as i64)
        .unwrap_or(0)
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
    let draft = complete_json(
        &creds,
        "只返回 JSON，不要写入。形状：{\"projectName\":\"\",\"axioms\":[{\"title\":\"\",\"content\":\"\",\"category\":\"custom\"}],\"protagonist\":{\"name\":\"\",\"aliases\":[],\"summary\":\"\",\"appearance\":\"\",\"visualAnchorPrompt\":\"\",\"personality\":[],\"backstory\":\"\",\"motivation\":\"\",\"abilities\":[]},\"outline\":{\"volumeTitle\":\"第一卷\",\"chapters\":[{\"title\":\"\",\"synopsis\":\"\"}]}}",
        &prompt,
    )
    .await?;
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

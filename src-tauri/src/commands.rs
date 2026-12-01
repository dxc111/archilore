use crate::host;
use archilore_agent::{abort_turn, run_turn, TurnRequest};
use archilore_blocks::{ContentBlock, SaveBlocksResult};
use archilore_library::ChatSessionUpdate;
use archilore_library::{
    ChatMessage, ChatSession, ChatSessionInput, OutlineDestroyResult, OutlineLoadResult,
    OutlineNode, OutlineNodeInput, OutlineRestoreResult, Project, ProjectInput, ProjectOpenResult,
    Success, SuccessCount, TrashedOutlineNode, Series, SeriesInput,
};
use archilore_models::{
    test_connection, ProviderStatus, TestConnectionParams, TestConnectionResult,
};
use archilore_secrets::{
    get_meta, save_api_key, set_base_url, set_default_model, KNOWN_PROVIDERS,
};
use tauri::{AppHandle, Emitter};

pub(crate) fn map_err(e: impl ToString) -> String {
    e.to_string()
}

#[tauri::command]
pub async fn app_exit(app: AppHandle) -> Result<(), String> {
    archilore_agent::pause_all_turns().await?;
    crate::EXIT_READY.store(true, std::sync::atomic::Ordering::SeqCst);
    app.exit(0);
    Ok(())
}

#[tauri::command(rename_all = "camelCase")]
pub fn series_list(app: AppHandle) -> Result<Vec<Series>, String> {
    host::library(&app)?.list_series().map_err(map_err)
}

/// `projectIds` move into the new series in the same step.
#[tauri::command(rename_all = "camelCase")]
pub fn series_create(
    app: AppHandle,
    data: SeriesInput,
    project_ids: Option<Vec<String>>,
) -> Result<Series, String> {
    host::library(&app)?
        .create_series(data, &project_ids.unwrap_or_default())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn series_update(app: AppHandle, data: SeriesInput) -> Result<Series, String> {
    host::library(&app)?.update_series(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn series_delete(app: AppHandle, id: String) -> Result<Success, String> {
    host::library(&app)?.delete_series(&id).map_err(map_err)
}

/// Put a book into a series, or take it out with `seriesId: null`.
#[tauri::command(rename_all = "camelCase")]
pub fn project_set_series(
    app: AppHandle,
    project_id: String,
    series_id: Option<String>,
) -> Result<Project, String> {
    host::library(&app)?
        .set_project_series(&project_id, series_id.as_deref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_list(app: AppHandle) -> Result<Vec<Project>, String> {
    host::library(&app)?.list_projects().map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_create(app: AppHandle, data: ProjectInput) -> Result<Project, String> {
    host::library(&app)?.create_project(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_open(app: AppHandle, id: String) -> Result<Option<ProjectOpenResult>, String> {
    let library = host::library(&app)?;
    let opened = library.open_project(&id).map_err(map_err)?;
    if opened.is_some() {
        // Heal the manuscript index in the background (block files and the
        // database are not one transaction).
        let project = id.clone();
        tauri::async_runtime::spawn(async move {
            let _ = library.ensure_indexed(&project);
        });
    }
    Ok(opened)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_save(app: AppHandle, data: ProjectInput) -> Result<Project, String> {
    host::library(&app)?.save_project(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_trash(app: AppHandle, id: String) -> Result<Success, String> {
    host::library(&app)?.trash_project(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_delete(app: AppHandle, id: String) -> Result<Success, String> {
    host::library(&app)?.trash_project(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_trash_list(app: AppHandle) -> Result<Vec<Project>, String> {
    host::library(&app)?.trash_list().map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_restore(app: AppHandle, id: String) -> Result<Success, String> {
    host::library(&app)?.restore_project(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_destroy(app: AppHandle, id: String) -> Result<Success, String> {
    host::library(&app)?.destroy_project(&id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn project_clear_trash(app: AppHandle) -> Result<SuccessCount, String> {
    host::library(&app)?.clear_trash().map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_load(app: AppHandle, project_id: String) -> Result<OutlineLoadResult, String> {
    host::library(&app)?
        .load_outline(&project_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_create_node(app: AppHandle, data: OutlineNodeInput) -> Result<OutlineNode, String> {
    host::library(&app)?
        .create_outline_node(data)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub async fn outline_update_node(
    app: AppHandle,
    data: OutlineNodeInput,
) -> Result<OutlineNode, String> {
    let finalized = data.status.as_deref() == Some("finalized");
    let lib = host::library(&app)?;
    let node = lib.update_outline_node(data).map_err(map_err)?;
    if finalized {
        // Save a lightweight snapshot before finalizing so the author can compare/restore later.
        let _ = lib.create_snapshot(&node.project_id, &node.id, "finalize", "定稿时自动留档");
        // Summarize in the background with the author's model; finalizing
        // returns at once and the outline picks up the summary when done.
        let config = crate::creds::creds(&app, None, None);
        let (project, id) = (node.project_id.clone(), node.id.clone());
        let app_emit = app.clone();
        tauri::async_runtime::spawn(async move {
            let result = archilore_agent::distill_chapter(
                lib,
                &project,
                &id,
                config,
                archilore_agent::DistillOptions { proposals: true },
            )
            .await;
            let _ = app_emit.emit(
                crate::MEMORY_UPDATED,
                match result {
                    Ok(report) => serde_json::json!({"projectId": project, "nodeId": id, "ok": true, "report": report}),
                    Err(error) => serde_json::json!({"projectId": project, "nodeId": id, "ok": false, "error": error}),
                },
            );
        });
    }
    Ok(node)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_delete_node(app: AppHandle, node_id: String) -> Result<Success, String> {
    host::library(&app)?
        .delete_outline_node(&node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_trash_node(app: AppHandle, node_id: String) -> Result<Success, String> {
    host::library(&app)?
        .trash_outline_node(&node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_trash_list(
    app: AppHandle,
    project_id: Option<String>,
) -> Result<Vec<TrashedOutlineNode>, String> {
    host::library(&app)?
        .list_trashed_outline(project_id.as_deref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_restore_node(
    app: AppHandle,
    node_id: String,
) -> Result<OutlineRestoreResult, String> {
    host::library(&app)?
        .restore_outline_node(&node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_destroy_node(
    app: AppHandle,
    node_id: String,
) -> Result<OutlineDestroyResult, String> {
    host::library(&app)?
        .destroy_outline_node(&node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_clear_trash(
    app: AppHandle,
    project_id: Option<String>,
) -> Result<SuccessCount, String> {
    host::library(&app)?
        .clear_outline_trash(project_id.as_deref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_move_node(app: AppHandle, data: OutlineNodeInput) -> Result<OutlineNode, String> {
    host::library(&app)?
        .update_outline_node(data)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn outline_reorder(
    app: AppHandle,
    project_id: String,
    node_id: String,
    target_parent_id: Option<String>,
    target_index: usize,
) -> Result<OutlineLoadResult, String> {
    host::library(&app)?
        .reorder_outline(
            &project_id,
            &node_id,
            target_parent_id.as_deref(),
            target_index,
        )
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn content_load_blocks(
    app: AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Vec<ContentBlock>, String> {
    host::library(&app)?
        .load_blocks(&project_id, &node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn content_save_blocks(
    app: AppHandle,
    project_id: String,
    node_id: String,
    blocks: Vec<ContentBlock>,
) -> Result<SaveBlocksResult, String> {
    host::library(&app)?
        .save_blocks(&project_id, &node_id, blocks)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn byok_save_key(app: AppHandle, provider: String, key: String) -> Result<Success, String> {
    let root = host::data_root(&app)?;
    save_api_key(&provider, &key).map_err(map_err)?;
    archilore_secrets::set_key_saved(root, &provider, !key.trim().is_empty()).map_err(map_err)?;
    Ok(Success { success: true })
}

#[tauri::command(rename_all = "camelCase")]
pub fn byok_get_providers(app: AppHandle) -> Result<Vec<ProviderStatus>, String> {
    let root = host::data_root(&app)?;
    let mut out = Vec::new();
    for provider in KNOWN_PROVIDERS {
        let has = archilore_secrets::key_configured(root, provider).map_err(map_err)?;
        let meta = get_meta(root, provider).map_err(map_err)?;
        out.push(ProviderStatus {
            provider: (*provider).to_string(),
            has_key: has,
            enabled: has || *provider == "ollama" || *provider == "custom",
            default_model: meta.default_model,
            base_url: meta.base_url,
        });
    }
    Ok(out)
}

#[tauri::command(rename_all = "camelCase")]
pub fn byok_save_default_model(
    app: AppHandle,
    provider: String,
    model_id: String,
) -> Result<Success, String> {
    let root = host::data_root(&app)?;
    set_default_model(root, &provider, &model_id).map_err(map_err)?;
    Ok(Success { success: true })
}

#[tauri::command(rename_all = "camelCase")]
pub fn byok_get_default_model(app: AppHandle, provider: String) -> Result<Option<String>, String> {
    let root = host::data_root(&app)?;
    Ok(get_meta(root, &provider).map_err(map_err)?.default_model)
}

#[tauri::command(rename_all = "camelCase")]
pub fn byok_save_base_url(
    app: AppHandle,
    provider: String,
    base_url: String,
) -> Result<Success, String> {
    let root = host::data_root(&app)?;
    set_base_url(root, &provider, &base_url).map_err(map_err)?;
    Ok(Success { success: true })
}

#[tauri::command(rename_all = "camelCase")]
pub async fn byok_test_connection(
    app: AppHandle,
    params: TestConnectionParams,
) -> Result<TestConnectionResult, String> {
    let root = host::data_root(&app)?;
    let mut params = params;
    let meta = get_meta(root, &params.provider).map_err(map_err)?;
    if params.base_url.as_deref().unwrap_or("").trim().is_empty() {
        params.base_url = meta.base_url;
    }
    if params.model_id.as_deref().unwrap_or("").trim().is_empty() {
        params.model_id = Some(
            meta.default_model
                .unwrap_or_else(|| default_model(&params.provider).into()),
        );
    }
    test_connection(params).await.map_err(map_err)
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSend {
    session_id: String,
    project_id: String,
    prompt: String,
    active_node_id: Option<String>,
    provider: Option<String>,
    model_id: Option<String>,
    /// `chat` | `draft` | `rewrite` | …; inferred when absent.
    #[serde(default)]
    mode: Option<String>,
    #[serde(default)]
    selection: Option<ChatSelection>,
    #[serde(default)]
    cursor: Option<archilore_agent::Cursor>,
    #[serde(default)]
    fallback_window: Option<archilore_agent::ProseFallback>,
    #[serde(default)]
    attached_lore_ids: Vec<String>,
}

#[derive(serde::Deserialize)]
pub struct ChatSelection {
    text: String,
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_session_list(
    app: AppHandle,
    project_id: String,
    node_id: Option<String>,
) -> Result<Vec<ChatSession>, String> {
    host::library(&app)?
        .list_sessions(&project_id, node_id.as_deref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_session_create(
    app: AppHandle,
    options: ChatSessionInput,
) -> Result<ChatSession, String> {
    host::library(&app)?
        .create_session(options)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_session_get(app: AppHandle, session_id: String) -> Result<Option<ChatSession>, String> {
    host::library(&app)?
        .get_session(&session_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_session_update(
    app: AppHandle,
    session_id: String,
    data: ChatSessionUpdate,
) -> Result<Option<ChatSession>, String> {
    let lib = host::library(&app)?;
    if let Some(node) = data.node_id {
        lib.update_session_node(&session_id, node.as_deref())
            .map_err(map_err)?;
    }
    if let Some(summary) = data.context_summary {
        lib.set_context_summary(&session_id, &summary)
            .map_err(map_err)?;
    }
    if let Some(title) = data.title {
        return lib
            .update_session_title(&session_id, &title)
            .map(Some)
            .map_err(map_err);
    }
    lib.get_session(&session_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_session_delete(app: AppHandle, session_id: String) -> Result<bool, String> {
    host::library(&app)?
        .delete_session(&session_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_active_path(app: AppHandle, session_id: String) -> Result<Vec<ChatMessage>, String> {
    host::library(&app)?
        .active_path(&session_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_all_messages(app: AppHandle, session_id: String) -> Result<Vec<ChatMessage>, String> {
    host::library(&app)?
        .list_messages(&session_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_switch_branch(
    app: AppHandle,
    session_id: String,
    message_id: String,
) -> Result<bool, String> {
    host::library(&app)?
        .switch_branch(&session_id, &message_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_prune_tools(
    app: AppHandle,
    session_id: String,
    keep_recent_turns: Option<i64>,
) -> Result<serde_json::Value, String> {
    let n = host::library(&app)?
        .prune_tool_results(&session_id, keep_recent_turns.unwrap_or(2))
        .map_err(map_err)?;
    Ok(serde_json::json!({ "prunedCount": n, "tokensSaved": 0 }))
}

#[tauri::command(rename_all = "camelCase")]
pub async fn chat_stream(app: AppHandle, data: ChatSend) -> Result<serde_json::Value, String> {
    let creds = crate::creds::creds(&app, data.provider.clone(), data.model_id.clone())?;
    crate::creds::remember_model(&app, &creds.provider, &creds.model);
    let library = host::library(&app)?;
    let app_emit = app.clone();
    run_turn(
        library.clone(),
        TurnRequest {
            session_id: data.session_id,
            project_id: data.project_id,
            active_node_id: data.active_node_id,
            resume_message_id: None,
            prompt: data.prompt,
            provider: creds.provider,
            model_id: creds.model,
            api_key: creds.key,
            base_url: creds.base,
            mode: data.mode,
            selection: data.selection.map(|s| s.text),
            cursor: data.cursor,
            fallback: data.fallback_window.map(|mut f| {
                f.before = tail_chars(&f.before, 4000);
                f.after = f.after.chars().take(1000).collect();
                f
            }),
            attached_lore_ids: data.attached_lore_ids,
        },
        move |event| {
            let _ = app_emit.emit(crate::CHAT_STREAM, event);
        },
    )
    .await
}

fn tail_chars(text: &str, limit: usize) -> String {
    let count = text.chars().count();
    text.chars().skip(count.saturating_sub(limit)).collect()
}

pub(crate) fn default_model(provider: &str) -> &'static str {
    match provider {
        "deepseek" => "deepseek-chat",
        "anthropic" => "claude-3-5-haiku-20241022",
        "google" => "gemini-2.5-flash",
        "ollama" => "",
        "groq" => "llama-3.3-70b-versatile",
        "zai" | "zai-coding-cn" => "glm-5.3-flash",
        "openrouter" => "openai/gpt-4o-mini",
        "custom" => "default",
        "openai" => "gpt-4o-mini",
        _ => "gpt-4o-mini",
    }
}

#[tauri::command(rename_all = "camelCase")]
pub fn chat_abort(session_id: Option<String>) -> Result<Success, String> {
    Ok(Success {
        success: session_id.as_deref().is_some_and(abort_turn),
    })
}

//! Story-memory commands: lore entries, chapter-anchored states, proposals,
//! and the "整理前情" backfill that runs in the background.

use crate::commands::map_err;
use crate::host;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

fn lib(app: &AppHandle) -> Result<&'static Arc<archilore_library::Library>, String> {
    host::library(app)
}

#[tauri::command(rename_all = "camelCase")]
pub fn entry_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_entries(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn entry_create(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.create_entry(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn entry_update(app: AppHandle, data: Value) -> Result<Value, String> {
    lib(&app)?.update_entry(data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn entry_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_entry(&id)
        .map(|r| json!(r))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn state_list(
    app: AppHandle,
    project_id: String,
    subject_kind: String,
    subject_id: String,
) -> Result<Vec<Value>, String> {
    lib(&app)?
        .list_states(&project_id, &subject_kind, &subject_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn state_add(app: AppHandle, project_id: String, data: Value) -> Result<Value, String> {
    lib(&app)?.add_state(&project_id, &data).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn state_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_state(&id)
        .map(|r| json!(r))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn state_as_of(
    app: AppHandle,
    project_id: String,
    subject_kind: String,
    as_of: Option<String>,
) -> Result<Value, String> {
    lib(&app)?
        .state_as_of_json(&project_id, &subject_kind, as_of.as_deref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn memory_list_summaries(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.rolling_summaries(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn memory_save_author_summary(
    app: AppHandle,
    project_id: String,
    node_id: String,
    summary: String,
) -> Result<Value, String> {
    lib(&app)?
        .save_author_summary(&project_id, &node_id, &summary)
        .map_err(map_err)?;
    Ok(json!({"success": true}))
}

#[tauri::command(rename_all = "camelCase")]
pub fn manuscript_search(
    app: AppHandle,
    project_id: String,
    query: String,
    limit: Option<usize>,
) -> Result<Value, String> {
    lib(&app)?
        .search_manuscript_for_author(&project_id, &query, limit.unwrap_or(200))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn manuscript_replace(
    app: AppHandle,
    project_id: String,
    find: String,
    replace: String,
    node_ids: Vec<String>,
) -> Result<Value, String> {
    lib(&app)?
        .replace_in_manuscript(&project_id, &find, &replace, &node_ids)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn snapshot_list(
    app: AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Vec<Value>, String> {
    lib(&app)?
        .list_snapshots(&project_id, &node_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn snapshot_create(
    app: AppHandle,
    project_id: String,
    node_id: String,
    reason: Option<String>,
    label: Option<String>,
) -> Result<Value, String> {
    lib(&app)?
        .create_snapshot(
            &project_id,
            &node_id,
            reason.as_deref().unwrap_or("manual"),
            label.as_deref().unwrap_or(""),
        )
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn snapshot_get(
    app: AppHandle,
    project_id: String,
    snapshot_id: String,
) -> Result<Value, String> {
    lib(&app)?
        .get_snapshot(&project_id, &snapshot_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn snapshot_restore(
    app: AppHandle,
    project_id: String,
    node_id: String,
    snapshot_id: String,
) -> Result<Value, String> {
    lib(&app)?
        .restore_snapshot(&project_id, &node_id, &snapshot_id)
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn snapshot_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_snapshot(&id)
        .map(|r| json!(r))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn proposal_list(
    app: AppHandle,
    project_id: String,
    status: Option<String>,
) -> Result<Vec<Value>, String> {
    lib(&app)?
        .list_proposals(&project_id, status.as_deref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn proposal_accept(app: AppHandle, id: String, edited: Option<Value>) -> Result<Value, String> {
    lib(&app)?
        .accept_proposal(&id, edited.as_ref())
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn proposal_reject(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .reject_proposal(&id)
        .map(|r| json!(r))
        .map_err(map_err)
}

fn running() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    static RUNNING: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
    RUNNING.get_or_init(|| Mutex::new(HashMap::new()))
}

#[tauri::command(rename_all = "camelCase")]
pub fn memory_backfill_estimate(app: AppHandle, project_id: String) -> Result<Value, String> {
    let mut estimate = archilore_agent::backfill_estimate(lib(&app)?, &project_id)?;
    estimate["running"] = json!(running()
        .lock()
        .map_err(|_| "整理状态锁不可用")?
        .contains_key(&project_id));
    Ok(estimate)
}

/// Start 整理前情 in the background. Progress arrives as `memory:backfill`.
#[tauri::command(rename_all = "camelCase")]
pub fn memory_backfill_start(app: AppHandle, project_id: String) -> Result<Value, String> {
    let library = lib(&app)?;
    let config = crate::creds::creds(&app, None, None);
    if let Err(reason) = &config {
        return Err(reason.clone());
    }
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut map = running().lock().map_err(|_| "整理状态锁不可用")?;
        if map.contains_key(&project_id) {
            return Ok(json!({"started": false, "running": true}));
        }
        map.insert(project_id.clone(), cancel.clone());
    }
    let app_emit = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = library.ensure_indexed(&project_id);
        let emit = |payload: Value| {
            let _ = app_emit.emit(crate::MEMORY_BACKFILL, payload);
        };
        let result = archilore_agent::backfill(library, &project_id, config, &cancel, |done, total, title| {
            emit(json!({"projectId": project_id, "done": done, "total": total, "current": title, "finished": false}));
        })
        .await;
        if let Ok(mut map) = running().lock() {
            map.remove(&project_id);
        }
        match result {
            Ok(report) => {
                emit(json!({"projectId": project_id, "finished": true, "report": report}))
            }
            Err(error) => emit(json!({"projectId": project_id, "finished": true, "error": error})),
        }
    });
    Ok(json!({"started": true}))
}

#[tauri::command(rename_all = "camelCase")]
pub fn memory_backfill_cancel(project_id: String) -> Result<Value, String> {
    let map = running().lock().map_err(|_| "整理状态锁不可用")?;
    if let Some(flag) = map.get(&project_id) {
        flag.store(true, Ordering::SeqCst);
        return Ok(json!({"success": true}));
    }
    Ok(json!({"success": false}))
}

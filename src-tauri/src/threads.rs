//! Thread (线索) commands.

use crate::commands::map_err;
use crate::host;
use serde_json::{json, Value};
use tauri::AppHandle;

fn lib(app: &AppHandle) -> Result<&'static std::sync::Arc<archilore_library::Library>, String> {
    host::library(app)
}

#[tauri::command(rename_all = "camelCase")]
pub fn thread_list(app: AppHandle, project_id: String) -> Result<Vec<Value>, String> {
    lib(&app)?.list_hooks(&project_id).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn thread_create(app: AppHandle, input: Value) -> Result<Value, String> {
    lib(&app)?.create_hook(input).map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn thread_update(app: AppHandle, input: Value) -> Result<Value, String> {
    lib(&app)?
        .update_hook(input)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn thread_delete(app: AppHandle, id: String) -> Result<Value, String> {
    lib(&app)?
        .delete_hook(&id)
        .map(|item| json!(item))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn thread_add_breadcrumb(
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
pub fn thread_resolve(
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

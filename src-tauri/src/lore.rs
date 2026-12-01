//! Lore CRUD commands: characters, locations, relationships, axioms, mentions, app settings.

use crate::commands::map_err;
use crate::host;
use serde_json::{json, Value};
use tauri::AppHandle;

fn lib(app: &AppHandle) -> Result<&'static std::sync::Arc<archilore_library::Library>, String> {
    host::library(app)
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

//! Plan, beat, draft-mark, thread-touch, chapter-read, and grouped-proposal Tauri commands.

use crate::host::library;
use archilore_library::{
    parse_plan_text, ApplyPlanResult, Beat, BeatInput, ChapterRead, DraftMark, ParsedPlan,
    PlanChain, Project, ThreadTouch,
};
use serde_json::Value;

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[tauri::command]
pub fn plan_set_premise(
    app: tauri::AppHandle,
    project_id: String,
    premise: String,
    origin: Option<String>,
) -> Result<Project, String> {
    library(&app)?
        .set_premise(&project_id, &premise, origin.as_deref().unwrap_or("author"))
        .map_err(err)
}

#[tauri::command]
pub fn plan_chain(
    app: tauri::AppHandle,
    project_id: String,
    node_id: Option<String>,
) -> Result<PlanChain, String> {
    library(&app)?
        .plan_chain(&project_id, node_id.as_deref())
        .map_err(err)
}

#[tauri::command]
pub fn plan_parse_text(raw: String) -> Result<ParsedPlan, String> {
    Ok(parse_plan_text(&raw))
}

#[tauri::command]
pub fn plan_apply_text(
    app: tauri::AppHandle,
    project_id: String,
    plan: ParsedPlan,
    overwrite_premise: Option<bool>,
) -> Result<ApplyPlanResult, String> {
    library(&app)?
        .apply_parsed_plan(&project_id, &plan, overwrite_premise.unwrap_or(false))
        .map_err(err)
}

#[tauri::command]
pub fn beat_list(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Vec<Beat>, String> {
    library(&app)?.list_beats(&project_id, &node_id).map_err(err)
}

#[tauri::command]
pub fn beat_list_project(app: tauri::AppHandle, project_id: String) -> Result<Vec<Beat>, String> {
    library(&app)?.list_project_beats(&project_id).map_err(err)
}

#[tauri::command]
pub fn beat_create(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
    data: BeatInput,
) -> Result<Beat, String> {
    library(&app)?
        .create_beat(&project_id, &node_id, data)
        .map_err(err)
}

#[tauri::command]
pub fn beat_update(
    app: tauri::AppHandle,
    project_id: String,
    beat_id: String,
    data: BeatInput,
) -> Result<Beat, String> {
    library(&app)?
        .update_beat(&project_id, &beat_id, data)
        .map_err(err)
}

#[tauri::command]
pub fn beat_delete(
    app: tauri::AppHandle,
    project_id: String,
    beat_id: String,
) -> Result<bool, String> {
    library(&app)?
        .delete_beat(&project_id, &beat_id)
        .map_err(err)
}

#[tauri::command]
pub fn beat_reorder(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
    beat_ids: Vec<String>,
) -> Result<Vec<Beat>, String> {
    library(&app)?
        .reorder_beats(&project_id, &node_id, &beat_ids)
        .map_err(err)
}

#[tauri::command]
pub fn draft_list(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Vec<DraftMark>, String> {
    library(&app)?
        .list_drafts(&project_id, &node_id)
        .map_err(err)
}

#[tauri::command]
pub fn draft_register(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
    beat_id: Option<String>,
    block_ids: Vec<String>,
) -> Result<Vec<DraftMark>, String> {
    library(&app)?
        .register_drafts(&project_id, &node_id, beat_id.as_deref(), &block_ids)
        .map_err(err)
}

#[tauri::command]
pub fn draft_set_state(
    app: tauri::AppHandle,
    project_id: String,
    draft_id: String,
    state: String,
) -> Result<DraftMark, String> {
    library(&app)?
        .set_draft_state(&project_id, &draft_id, &state)
        .map_err(err)
}

#[tauri::command]
pub fn draft_mark_edited(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
    block_ids: Vec<String>,
) -> Result<usize, String> {
    library(&app)?
        .mark_blocks_edited(&project_id, &node_id, &block_ids)
        .map_err(err)
}

#[tauri::command]
pub fn draft_confirm_all(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
) -> Result<usize, String> {
    library(&app)?
        .confirm_all_drafts(&project_id, &node_id)
        .map_err(err)
}

#[tauri::command]
pub fn draft_delete(
    app: tauri::AppHandle,
    project_id: String,
    draft_id: String,
) -> Result<bool, String> {
    library(&app)?
        .delete_draft(&project_id, &draft_id)
        .map_err(err)
}

#[tauri::command]
pub fn thread_touch_record(
    app: tauri::AppHandle,
    project_id: String,
    thread_id: String,
    node_id: String,
    kind: String,
    note: String,
) -> Result<ThreadTouch, String> {
    library(&app)?
        .record_thread_touch(&project_id, &thread_id, &node_id, &kind, &note, "author")
        .map_err(err)
}

#[tauri::command]
pub fn thread_touch_list(
    app: tauri::AppHandle,
    project_id: String,
    thread_id: Option<String>,
) -> Result<Vec<ThreadTouch>, String> {
    library(&app)?
        .list_thread_touches(&project_id, thread_id.as_deref())
        .map_err(err)
}

#[tauri::command]
pub fn chapter_read_latest(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Option<ChapterRead>, String> {
    library(&app)?
        .latest_chapter_read(&project_id, &node_id)
        .map_err(err)
}

#[tauri::command]
pub fn chapter_read_list(
    app: tauri::AppHandle,
    project_id: String,
    node_id: String,
) -> Result<Vec<ChapterRead>, String> {
    library(&app)?
        .list_chapter_reads(&project_id, &node_id)
        .map_err(err)
}

#[tauri::command]
pub fn proposal_group_list(
    app: tauri::AppHandle,
    project_id: String,
    group_id: String,
) -> Result<Vec<Value>, String> {
    library(&app)?
        .list_proposals_by_group(&project_id, &group_id)
        .map_err(err)
}

#[tauri::command]
pub fn proposal_group_accept(
    app: tauri::AppHandle,
    project_id: String,
    group_id: String,
) -> Result<Value, String> {
    library(&app)?
        .accept_proposal_group(&project_id, &group_id)
        .map_err(err)
}

#[tauri::command]
pub fn proposal_group_reject(
    app: tauri::AppHandle,
    project_id: String,
    group_id: String,
) -> Result<Value, String> {
    library(&app)?
        .reject_proposal_group(&project_id, &group_id)
        .map_err(err)
}

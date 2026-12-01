//! Archilore Tauri shell.
//! Process startup only creates the window. Library opens on first command.

mod assist;
mod chat;
mod commands;
mod creds;
mod host;
mod io;
mod lore;
mod memory;
mod plan;
mod skills;
mod threads;

use tauri::Emitter;
static EXIT_READY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
const BEFORE_EXIT: &str = "app:before-exit";
pub(crate) const CHAT_STREAM: &str = "chat:stream";
pub(crate) const MEMORY_UPDATED: &str = "memory:updated";
pub(crate) const MEMORY_BACKFILL: &str = "memory:backfill";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init())
        .setup(|_app| {
            // Intentionally empty: do not open SQLite, keyring, HTTP, or narrative tools.
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_exit,
            commands::series_list,
            commands::series_create,
            commands::series_update,
            commands::series_delete,
            commands::project_set_series,
            commands::project_list,
            commands::project_create,
            commands::project_open,
            commands::project_save,
            commands::project_trash,
            commands::project_delete,
            commands::project_trash_list,
            commands::project_restore,
            commands::project_destroy,
            commands::project_clear_trash,
            commands::outline_load,
            commands::outline_create_node,
            commands::outline_update_node,
            commands::outline_delete_node,
            commands::outline_trash_node,
            commands::outline_trash_list,
            commands::outline_restore_node,
            commands::outline_destroy_node,
            commands::outline_clear_trash,
            commands::outline_move_node,
            commands::outline_reorder,
            commands::content_load_blocks,
            commands::content_save_blocks,
            commands::byok_save_key,
            commands::byok_get_providers,
            commands::byok_save_default_model,
            commands::byok_get_default_model,
            commands::byok_save_base_url,
            commands::byok_test_connection,
            commands::chat_session_list,
            commands::chat_session_create,
            commands::chat_session_get,
            commands::chat_session_update,
            commands::chat_session_delete,
            commands::chat_active_path,
            commands::chat_all_messages,
            commands::chat_switch_branch,
            commands::chat_prune_tools,
            commands::chat_stream,
            commands::chat_abort,
            lore::character_list,
            lore::character_create,
            lore::character_update,
            lore::character_delete,
            lore::character_search,
            lore::character_toggle_scope,
            lore::location_list,
            lore::location_create,
            lore::location_update,
            lore::location_delete,
            lore::location_toggle_scope,
            lore::relationship_list,
            lore::axiom_list,
            lore::axiom_create,
            lore::axiom_update,
            lore::axiom_delete,
            lore::axiom_toggle_scope,
            skills::skill_list,
            skills::skill_import,
            skills::skill_remove,
            skills::skill_set_mode,
            skills::job_prompt_list,
            skills::job_prompt_save,
            skills::job_prompt_reset,
            memory::entry_list,
            memory::entry_create,
            memory::entry_update,
            memory::entry_delete,
            memory::state_list,
            memory::state_add,
            memory::state_delete,
            memory::state_as_of,
            memory::memory_list_summaries,
            memory::memory_save_author_summary,
            memory::manuscript_search,
            memory::manuscript_replace,
            memory::snapshot_list,
            memory::snapshot_create,
            memory::snapshot_get,
            memory::snapshot_restore,
            memory::snapshot_delete,
            memory::proposal_list,
            memory::proposal_accept,
            memory::proposal_reject,
            memory::memory_backfill_estimate,
            memory::memory_backfill_start,
            memory::memory_backfill_cancel,
            threads::thread_list,
            threads::thread_create,
            threads::thread_update,
            threads::thread_delete,
            threads::thread_add_breadcrumb,
            threads::thread_resolve,
            lore::mention_list,
            lore::mention_dismiss,
            lore::mention_note,
            lore::app_setting_get,
            lore::app_setting_set,
            io::import_txt_analyze,
            io::import_txt_execute,
            io::export_start,
            io::export_reveal,
            io::vault_get,
            io::vault_set,
            io::vault_reveal,
            io::vault_sync,
            io::dialog_open_file,
            io::dialog_save_file,
            chat::chat_accept_character,
            chat::chat_accept_location,
            chat::chat_accept_foreshadowing,
            chat::chat_accept_outline_deletion,
            chat::chat_metabolize,
            chat::chat_resume,
            chat::byok_get_models,
            chat::byok_fetch_models,
            assist::deai_lint,
            assist::deai_rewrite,
            assist::pacing_evaluate,
            assist::pacing_analyze,
            assist::agent_generate,
            assist::agent_audit,
            assist::agent_wizard,
            assist::agent_branding,
            assist::agent_chapter_titles,
            assist::agent_character,
            assist::agent_location,
            assist::agent_axiom,
            assist::agent_extract,
            assist::agent_names,
            plan::plan_set_premise,
            plan::plan_chain,
            plan::plan_parse_text,
            plan::plan_apply_text,
            plan::beat_list,
            plan::beat_list_project,
            plan::beat_create,
            plan::beat_update,
            plan::beat_delete,
            plan::beat_reorder,
            plan::draft_list,
            plan::draft_register,
            plan::draft_set_state,
            plan::draft_mark_edited,
            plan::draft_confirm_all,
            plan::draft_delete,
            plan::thread_touch_record,
            plan::thread_touch_list,
            plan::chapter_read_latest,
            plan::chapter_read_list,
            plan::proposal_group_list,
            plan::proposal_group_accept,
            plan::proposal_group_reject,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Archilore")
        .run(|app, event| {
            if EXIT_READY.load(std::sync::atomic::Ordering::SeqCst) {
                return;
            }
            match event {
                tauri::RunEvent::WindowEvent {
                    event: tauri::WindowEvent::CloseRequested { api, .. },
                    ..
                } => {
                    api.prevent_close();
                    let _ = app.emit(BEFORE_EXIT, ());
                }
                tauri::RunEvent::ExitRequested { api, .. } => {
                    api.prevent_exit();
                    let _ = app.emit(BEFORE_EXIT, ());
                }
                _ => {}
            }
        });
}

pub use host::library;

//! Archilore Tauri shell.
//! Process startup only creates the window. Library opens on first command.

mod author;
mod commands;
mod host;
mod memory;
mod skills;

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
            author::character_list,
            author::character_create,
            author::character_update,
            author::character_delete,
            author::character_search,
            author::character_toggle_scope,
            author::location_list,
            author::location_create,
            author::location_update,
            author::location_delete,
            author::location_toggle_scope,
            author::relationship_list,
            author::axiom_list,
            author::axiom_create,
            author::axiom_update,
            author::axiom_delete,
            author::axiom_toggle_scope,
            skills::skill_list,
            skills::skill_import,
            skills::skill_remove,
            skills::skill_set_mode,
            memory::entry_list,
            memory::entry_create,
            memory::entry_update,
            memory::entry_delete,
            memory::state_list,
            memory::state_add,
            memory::state_delete,
            memory::proposal_list,
            memory::proposal_accept,
            memory::proposal_reject,
            memory::memory_backfill_estimate,
            memory::memory_backfill_start,
            memory::memory_backfill_cancel,
            author::hook_list,
            author::hook_create,
            author::hook_update,
            author::hook_delete,
            author::hook_add_breadcrumb,
            author::hook_resolve,
            author::mention_list,
            author::mention_dismiss,
            author::mention_note,
            author::app_setting_get,
            author::app_setting_set,
            author::import_txt_analyze,
            author::import_txt_execute,
            author::export_start,
            author::export_reveal,
            author::vault_get,
            author::vault_set,
            author::vault_reveal,
            author::vault_sync,
            author::dialog_open_file,
            author::dialog_save_file,
            author::chat_accept_character,
            author::chat_accept_location,
            author::chat_accept_foreshadowing,
            author::chat_accept_outline_deletion,
            author::chat_metabolize,
            author::chat_resume,
            author::byok_get_models,
            author::byok_fetch_models,
            author::deai_lint,
            author::deai_rewrite,
            author::pacing_evaluate,
            author::pacing_analyze,
            author::agent_generate,
            author::agent_audit,
            author::agent_wizard,
            author::agent_branding,
            author::agent_chapter_titles,
            author::agent_character,
            author::agent_location,
            author::agent_axiom,
            author::agent_extract,
            author::agent_names,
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

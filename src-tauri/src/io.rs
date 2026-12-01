//! Import, export, folder-export (vault), and file dialog commands.

use crate::commands::map_err;
use crate::host;
use archilore_library::{analyze_txt_file, export_manuscript};
use serde_json::{json, Value};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

fn lib(app: &AppHandle) -> Result<&'static std::sync::Arc<archilore_library::Library>, String> {
    host::library(app)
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

//! Writing technique packs (写作技法): list, import from a folder the author
//! picked, remove, and enable per book. A book in a series follows the
//! series' list.

use crate::commands::map_err;
use crate::host;
use archilore_library::{ProjectInput, SeriesInput};
use serde_json::{json, Value};

fn enabled(app: &tauri::AppHandle, project_id: &str) -> Result<(Value, Option<String>), String> {
    let lib = host::library(app)?;
    let opened = lib
        .open_project(project_id)
        .map_err(map_err)?
        .ok_or("作品未找到")?;
    match opened.project.series_id.clone() {
        Some(series) => {
            let row = lib
                .list_series()
                .map_err(map_err)?
                .into_iter()
                .find(|s| s.id == series)
                .ok_or("系列未找到")?;
            Ok((row.settings, Some(series)))
        }
        None => Ok((opened.project.settings, None)),
    }
}

#[tauri::command(rename_all = "camelCase")]
pub fn skill_list(app: tauri::AppHandle, project_id: Option<String>) -> Result<Vec<Value>, String> {
    let root = host::data_root(&app)?;
    let modes: Vec<(String, String)> = match project_id.as_deref() {
        Some(id) => {
            let (settings, _) = enabled(&app, id)?;
            settings["skills"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|s| {
                    Some((
                        s["name"].as_str()?.to_string(),
                        s["mode"].as_str().unwrap_or("auto").to_string(),
                    ))
                })
                .collect()
        }
        None => Vec::new(),
    };
    Ok(archilore_skills::list(root)
        .into_iter()
        .map(|skill| {
            let mode = modes
                .iter()
                .find(|(n, _)| *n == skill.name)
                .map(|(_, m)| m.clone());
            let mut value = json!(skill);
            value["mode"] = json!(mode);
            value
        })
        .collect())
}

#[tauri::command(rename_all = "camelCase")]
pub fn skill_import(app: tauri::AppHandle, path: String) -> Result<Value, String> {
    let root = host::data_root(&app)?;
    archilore_skills::install(root, std::path::Path::new(&path))
        .map(|report| json!(report))
        .map_err(map_err)
}

#[tauri::command(rename_all = "camelCase")]
pub fn skill_remove(app: tauri::AppHandle, name: String) -> Result<bool, String> {
    archilore_skills::remove(host::data_root(&app)?, &name).map_err(map_err)
}

/// `mode`: `always`, `auto` or `off`.
#[tauri::command(rename_all = "camelCase")]
pub fn skill_set_mode(
    app: tauri::AppHandle,
    project_id: String,
    name: String,
    mode: String,
) -> Result<Value, String> {
    if archilore_skills::get(host::data_root(&app)?, &name).is_none() {
        return Err(format!("没有名为「{name}」的写作技法"));
    }
    let (mut settings, series) = enabled(&app, &project_id)?;
    if !settings.is_object() {
        settings = json!({});
    }
    let mut list: Vec<Value> = settings["skills"]
        .as_array()
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter(|s| s["name"].as_str() != Some(name.as_str()))
        .collect();
    match mode.as_str() {
        "always" | "auto" => list.push(json!({"name": name, "mode": mode})),
        "off" => {}
        _ => return Err("启用方式无效".into()),
    }
    settings["skills"] = json!(list);
    let lib = host::library(&app)?;
    match series {
        Some(id) => {
            lib.update_series(SeriesInput {
                id: Some(id),
                settings: Some(settings),
                ..Default::default()
            })
            .map_err(map_err)?;
        }
        None => {
            lib.save_project(ProjectInput {
                id: Some(project_id),
                settings: Some(settings),
                ..Default::default()
            })
            .map_err(map_err)?;
        }
    }
    Ok(json!({"success": true, "skills": list}))
}

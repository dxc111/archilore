//! Local vault mirror: one folder per workspace, written only when the author syncs.

use crate::{Library, Result};
use rusqlite::params;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

impl Library {
    pub fn resolve_vault_path(&self, workspace_id: &str) -> Result<String> {
        let stored = self.with_conn(|conn| {
            conn.query_row(
                "SELECT vault_path FROM workspaces WHERE id = ?1",
                params![workspace_id],
                |row| row.get::<_, Option<String>>(0),
            )
            .map_err(Into::into)
        })?;
        if let Some(path) = stored.filter(|path| !path.trim().is_empty()) {
            fs::create_dir_all(&path)?;
            return Ok(path);
        }
        let fallback = self.data_root().join("vaults").join(workspace_id);
        fs::create_dir_all(&fallback)?;
        Ok(fallback.to_string_lossy().to_string())
    }

    pub fn set_vault_path(&self, workspace_id: &str, path: &str) -> Result<String> {
        fs::create_dir_all(path)?;
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE workspaces SET vault_path = ?1, updated_at = datetime('now') WHERE id = ?2",
                params![path, workspace_id],
            )
            .map_err(Into::into)
        })?;
        Ok(path.to_string())
    }

    pub fn sync_vault(&self, workspace_id: &str) -> Result<Value> {
        let root = self.resolve_vault_path(workspace_id)?;
        let mut files = 0u32;
        let workspace: Value = self.with_conn(|conn| {
            conn.query_row(
                "SELECT id, name, description, color, icon FROM workspaces WHERE id = ?1",
                params![workspace_id],
                |row| {
                    Ok(json!({
                        "id": row.get::<_, String>(0)?,
                        "name": row.get::<_, String>(1)?,
                        "description": row.get::<_, String>(2)?,
                        "color": row.get::<_, String>(3)?,
                        "icon": row.get::<_, String>(4)?,
                    }))
                },
            )
            .map_err(Into::into)
        })?;
        let axioms = self.axiom_rows(workspace_id, None, Some("universe"))?;
        let characters = self.character_rows(workspace_id, None, Some("universe"))?;
        let universe = json!({
            "workspace": workspace,
            "axioms": axioms,
            "characters": characters,
            "syncedAt": archilore_blocks::iso_now(),
        });
        write_json(&root, "universe.json", &universe)?;
        files += 1;

        let projects = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, name, description, template, settings FROM projects
                 WHERE workspace_id = ?1 AND deleted_at IS NULL",
            )?;
            let rows = stmt.query_map(params![workspace_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                ))
            })?;
            rows.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(Into::into)
        })?;

        let names: Vec<_> = projects
            .iter()
            .map(|(_, name, _, _, _)| sanitize(name).to_lowercase())
            .collect();
        for (project_id, name, description, template, settings) in projects {
            let dir = format!("{root}/{}", unique_name(&name, &project_id, &names));
            fs::create_dir_all(&dir)?;
            write_json(
                &dir,
                "project.json",
                &json!({
                    "id": project_id,
                    "name": name,
                    "description": description,
                    "template": template,
                    "settings": serde_json::from_str::<Value>(&settings).unwrap_or(json!({})),
                }),
            )?;
            files += 1;
            let project_axioms = self.axiom_rows(workspace_id, Some(&project_id), None)?;
            let mut axiom_md = format!("# 《{name}》世界观公理\n\n");
            for axiom in &project_axioms {
                axiom_md.push_str(&format!(
                    "### [{}] {}\n\n{}\n\n",
                    axiom["category"].as_str().unwrap_or(""),
                    axiom["title"].as_str().unwrap_or(""),
                    axiom["content"].as_str().unwrap_or("")
                ));
            }
            fs::write(format!("{dir}/axioms.md"), axiom_md)?;
            files += 1;
            let people = self.character_rows(workspace_id, Some(&project_id), None)?;
            write_json(&dir, "characters.json", &json!(people))?;
            files += 1;
            files += self.write_chapters(&dir, &project_id)?;
        }

        Ok(json!({ "success": true, "path": root, "filesCount": files }))
    }

    fn axiom_rows(
        &self,
        workspace_id: &str,
        project_id: Option<&str>,
        scope: Option<&str>,
    ) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT title, content, category, enabled FROM axioms
                 WHERE workspace_id = ?1
                   AND (?2 IS NULL OR project_id = ?2)
                   AND (?3 IS NULL OR scope = ?3)
                   AND (?3 IS NOT NULL OR scope != 'universe')
                 ORDER BY sort_order",
            )?;
            let rows = stmt.query_map(params![workspace_id, project_id, scope], |row| {
                Ok(json!({
                    "title": row.get::<_, String>(0)?,
                    "content": row.get::<_, String>(1)?,
                    "category": row.get::<_, String>(2)?,
                    "enabled": row.get::<_, i64>(3)? == 1,
                }))
            })?;
            rows.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(Into::into)
        })
    }

    fn character_rows(
        &self,
        workspace_id: &str,
        project_id: Option<&str>,
        scope: Option<&str>,
    ) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{} WHERE workspace_id = ?1
                   AND (?2 IS NULL OR project_id = ?2)
                   AND (?3 IS NULL OR scope = ?3)
                   AND (?3 IS NOT NULL OR scope != 'universe')",
                crate::lore::CHARACTER_SQL
            ))?;
            let rows = stmt.query_map(
                params![workspace_id, project_id, scope],
                crate::lore::map_character,
            )?;
            rows.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(Into::into)
        })
    }

    fn write_chapters(&self, project_dir: &str, project_id: &str) -> Result<u32> {
        let nodes = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, parent_id, title, level FROM outline_nodes
                 WHERE project_id = ?1 AND deleted_at IS NULL
                 ORDER BY sort_order",
            )?;
            let rows = stmt.query_map(params![project_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, Option<String>>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                ))
            })?;
            rows.collect::<std::result::Result<Vec<_>, _>>()
                .map_err(Into::into)
        })?;
        let volumes_dir = format!("{project_dir}/Volumes");
        fs::create_dir_all(&volumes_dir)?;
        let mut files = 0u32;
        let names: Vec<_> = nodes
            .iter()
            .map(|(_, _, title, _)| sanitize(title).to_lowercase())
            .collect();
        for (id, parent_id, title, level) in &nodes {
            if level == "volume" {
                continue;
            }
            let volume = parent_id.as_ref().and_then(|parent| {
                nodes
                    .iter()
                    .find(|(volume_id, _, _, volume_level)| {
                        volume_id == parent && volume_level == "volume"
                    })
                    .map(|(id, _, volume_title, _)| unique_name(volume_title, id, &names))
            });
            let folder = match &volume {
                Some(volume_title) => format!("{volumes_dir}/{}", sanitize(volume_title)),
                None => format!("{project_dir}/Chapters"),
            };
            fs::create_dir_all(&folder)?;
            let blocks = self.load_blocks(project_id, id)?;
            let mut body = format!("# {title}\n\n");
            if let Some(volume_title) = &volume {
                body.push_str(&format!("> 所属分卷: {volume_title}\n\n"));
            }
            for block in blocks {
                if block.block_type == "note" {
                    continue;
                }
                let text = archilore_blocks::prose_text(&block.content);
                if !text.is_empty() {
                    body.push_str(&text);
                    body.push_str("\n\n");
                }
            }
            fs::write(
                format!("{folder}/{}.md", unique_name(title, id, &names)),
                body,
            )?;
            files += 1;
        }
        Ok(files)
    }
}

fn unique_name(title: &str, id: &str, names: &[String]) -> String {
    let name = sanitize(title);
    if names.iter().filter(|n| **n == name.to_lowercase()).count() > 1 {
        format!("{name}-{id}")
    } else {
        name
    }
}

fn write_json(dir: &str, name: &str, value: &Value) -> Result<()> {
    fs::write(
        Path::new(dir).join(name),
        serde_json::to_string_pretty(value)?,
    )?;
    Ok(())
}

fn sanitize(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|ch| match ch {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            _ => ch,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        "untitled".into()
    } else {
        trimmed.to_string()
    }
}

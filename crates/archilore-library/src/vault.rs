//! Folder export: the whole library mirrored as plain files, written only when
//! the author asks. Each series gets a folder holding its books; a standalone
//! book gets its own folder at the top level.

use crate::{Library, Project, Result};
use rusqlite::params;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;

const VAULT_KEY: &str = "vaultPath";

impl Library {
    pub fn resolve_vault_path(&self) -> Result<String> {
        let stored = self.get_setting(VAULT_KEY)?;
        if let Some(path) = stored.as_str().filter(|path| !path.trim().is_empty()) {
            fs::create_dir_all(path)?;
            return Ok(path.to_string());
        }
        let fallback = self.data_root().join("vaults").join("library");
        fs::create_dir_all(&fallback)?;
        Ok(fallback.to_string_lossy().to_string())
    }

    pub fn set_vault_path(&self, path: &str) -> Result<String> {
        fs::create_dir_all(path)?;
        self.set_setting(VAULT_KEY, &json!(path))?;
        Ok(path.to_string())
    }

    pub fn sync_vault(&self) -> Result<Value> {
        let root = self.resolve_vault_path()?;
        let mut files = 0u32;
        let series = self.list_series()?;
        let books = self.list_projects()?;

        let top_names: Vec<String> = series
            .iter()
            .map(|item| sanitize(&item.name).to_lowercase())
            .chain(
                books
                    .iter()
                    .filter(|book| book.series_id.is_none())
                    .map(|book| sanitize(&book.name).to_lowercase()),
            )
            .collect();

        for item in &series {
            let dir = format!("{root}/{}", unique_name(&item.name, &item.id, &top_names));
            fs::create_dir_all(&dir)?;
            let members: Vec<&Project> = books
                .iter()
                .filter(|book| book.series_id.as_deref() == Some(item.id.as_str()))
                .collect();
            let ids: Vec<String> = members.iter().map(|book| book.id.clone()).collect();
            write_json(
                &dir,
                "series.json",
                &json!({
                    "series": item,
                    "sharedRules": self.axiom_rows(&ids, Some("series"))?,
                    "sharedCharacters": self.character_rows(&ids, Some("series"))?,
                    "syncedAt": archilore_blocks::iso_now(),
                }),
            )?;
            files += 1;
            let names: Vec<String> = members
                .iter()
                .map(|book| sanitize(&book.name).to_lowercase())
                .collect();
            for book in members {
                let book_dir = format!("{dir}/{}", unique_name(&book.name, &book.id, &names));
                files += self.write_book(&book_dir, book)?;
            }
        }

        for book in books.iter().filter(|book| book.series_id.is_none()) {
            let dir = format!("{root}/{}", unique_name(&book.name, &book.id, &top_names));
            files += self.write_book(&dir, book)?;
        }

        Ok(json!({ "success": true, "path": root, "filesCount": files }))
    }

    fn write_book(&self, dir: &str, book: &Project) -> Result<u32> {
        fs::create_dir_all(dir)?;
        let ids = [book.id.clone()];
        write_json(
            dir,
            "project.json",
            &json!({
                "id": book.id,
                "name": book.name,
                "description": book.description,
                "template": book.template,
                "settings": book.settings,
            }),
        )?;
        let rules = self.axiom_rows(&ids, Some("project"))?;
        let mut rules_md = format!("# 《{}》规则\n\n", book.name);
        for rule in &rules {
            rules_md.push_str(&format!(
                "### [{}] {}\n\n{}\n\n",
                rule["category"].as_str().unwrap_or(""),
                rule["title"].as_str().unwrap_or(""),
                rule["content"].as_str().unwrap_or("")
            ));
        }
        fs::write(format!("{dir}/rules.md"), rules_md)?;
        let people = self.character_rows(&ids, Some("project"))?;
        write_json(dir, "characters.json", &json!(people))?;
        // Entries, threads and chapter-anchored states, so the folder holds
        // the whole story bible, not only people and rules.
        let entries: Vec<_> = self
            .list_entries(&book.id)?
            .into_iter()
            .filter(|e| e["projectId"] == book.id.as_str())
            .collect();
        write_json(dir, "entries.json", &json!(entries))?;
        write_json(dir, "threads.json", &json!(self.list_hooks(&book.id)?))?;
        let mut states = Vec::new();
        for kind in ["character", "location", "entry", "relationship"] {
            for (subject, aspects) in self.state_as_of(&book.id, kind, None)? {
                states.push(json!({"subjectKind": kind, "subjectId": subject, "latest": aspects}));
            }
        }
        states.sort_by(|a, b| a.to_string().cmp(&b.to_string()));
        write_json(dir, "states.json", &json!(states))?;
        Ok(6 + self.write_chapters(dir, &book.id)?)
    }

    fn axiom_rows(&self, project_ids: &[String], scope: Option<&str>) -> Result<Vec<Value>> {
        let mut out = Vec::new();
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT title, content, category, enabled FROM axioms
                 WHERE project_id = ?1 AND (?2 IS NULL OR scope = ?2)
                 ORDER BY sort_order",
            )?;
            for project_id in project_ids {
                let rows = stmt.query_map(params![project_id, scope], |row| {
                    Ok(json!({
                        "title": row.get::<_, String>(0)?,
                        "content": row.get::<_, String>(1)?,
                        "category": row.get::<_, String>(2)?,
                        "enabled": row.get::<_, i64>(3)? == 1,
                    }))
                })?;
                for row in rows {
                    out.push(row?);
                }
            }
            Ok(())
        })?;
        Ok(out)
    }

    fn character_rows(&self, project_ids: &[String], scope: Option<&str>) -> Result<Vec<Value>> {
        let mut out = Vec::new();
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{} WHERE project_id = ?1 AND (?2 IS NULL OR scope = ?2)",
                crate::lore::CHARACTER_SQL
            ))?;
            for project_id in project_ids {
                for row in stmt.query_map(params![project_id, scope], crate::lore::map_character)? {
                    out.push(row?);
                }
            }
            Ok(())
        })?;
        Ok(out)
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

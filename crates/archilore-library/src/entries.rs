//! General lore entries: factions, items, terms, power systems, custom.
//! Same scope rule as characters (`VISIBLE_TO_PROJECT`).

use crate::lore::{context_mode, parse_json, VISIBLE_TO_PROJECT};
use crate::{iso_now, Library, LibraryError, Result, Success};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use uuid::Uuid;

pub const ENTRY_KINDS: &[&str] = &["faction", "item", "term", "power", "custom"];

const ENTRY_SQL: &str = "SELECT id, project_id, scope, kind, name, aliases, summary, body, fields, context_mode, created_at, updated_at FROM lore_entries";

fn map_entry(r: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
        "id": r.get::<_, String>(0)?,
        "projectId": r.get::<_, String>(1)?,
        "scope": r.get::<_, String>(2)?,
        "kind": r.get::<_, String>(3)?,
        "name": r.get::<_, String>(4)?,
        "aliases": parse_json(r.get::<_, String>(5)?, json!([])),
        "summary": r.get::<_, String>(6)?,
        "body": r.get::<_, String>(7)?,
        "fields": parse_json(r.get::<_, String>(8)?, json!({})),
        "contextMode": r.get::<_, String>(9)?,
        "createdAt": r.get::<_, String>(10)?,
        "updatedAt": r.get::<_, String>(11)?,
    }))
}

fn str_of<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .unwrap_or("")
}

fn kind_of(v: &Value) -> Result<&'static str> {
    let kind = str_of(v, "kind");
    ENTRY_KINDS
        .iter()
        .find(|k| **k == kind)
        .copied()
        .or_else(|| kind.is_empty().then_some("custom"))
        .ok_or_else(|| LibraryError::Message("条目类别无效".into()))
}

fn load(conn: &Connection, id: &str) -> Result<Value> {
    conn.query_row(&format!("{ENTRY_SQL} WHERE id = ?1"), [id], map_entry)
        .optional()?
        .ok_or_else(|| LibraryError::Message("条目未找到".into()))
}

fn scope_for(conn: &Connection, project: &str, requested: &str) -> Result<&'static str> {
    if requested != "series" {
        return Ok("project");
    }
    let series: Option<String> = conn.query_row(
        "SELECT series_id FROM projects WHERE id = ?1",
        [project],
        |r| r.get(0),
    )?;
    Ok(if series.is_some() {
        "series"
    } else {
        "project"
    })
}

fn names(v: &Value) -> Vec<String> {
    let mut out = vec![str_of(v, "name").to_lowercase()];
    if let Some(aliases) = v.get("aliases").and_then(Value::as_array) {
        out.extend(
            aliases
                .iter()
                .filter_map(Value::as_str)
                .map(|a| a.trim().to_lowercase()),
        );
    }
    out.retain(|n| !n.is_empty());
    out
}

impl Library {
    pub fn list_entries(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{ENTRY_SQL} WHERE {VISIBLE_TO_PROJECT} ORDER BY kind, created_at, id"
            ))?;
            let rows = stmt
                .query_map(params![project_id], map_entry)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_entry(&self, data: Value) -> Result<Value> {
        let project = str_of(&data, "projectId").to_string();
        let name = str_of(&data, "name").to_string();
        if project.is_empty() || name.is_empty() {
            return Err(LibraryError::Message("条目需要名字并属于一本书".into()));
        }
        let kind = kind_of(&data)?;
        let id = Uuid::new_v4().to_string();
        self.with_conn(|conn| {
            let scope = scope_for(conn, &project, str_of(&data, "scope"))?;
            conn.execute(
                "INSERT INTO lore_entries (id, project_id, scope, kind, name, aliases, summary, body, fields, context_mode, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)",
                params![
                    id,
                    project,
                    scope,
                    kind,
                    name,
                    data.get("aliases").filter(|v| v.is_array()).map(Value::to_string).unwrap_or_else(|| "[]".into()),
                    str_of(&data, "summary"),
                    str_of(&data, "body"),
                    data.get("fields").filter(|v| v.is_object()).map(Value::to_string).unwrap_or_else(|| "{}".into()),
                    context_mode(&data, "auto"),
                    iso_now(),
                ],
            )?;
            load(conn, &id)
        })
    }

    pub fn update_entry(&self, data: Value) -> Result<Value> {
        let id = str_of(&data, "id").to_string();
        self.with_conn(|conn| {
            let mut current = load(conn, &id)?;
            if let (Some(dst), Some(src)) = (current.as_object_mut(), data.as_object()) {
                for (key, value) in src {
                    if !["id", "projectId"].contains(&key.as_str()) {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            if str_of(&current, "name").is_empty() {
                return Err(LibraryError::Message("条目名字不能为空".into()));
            }
            let kind = kind_of(&current)?;
            let scope = scope_for(conn, str_of(&current, "projectId"), str_of(&current, "scope"))?;
            conn.execute(
                "UPDATE lore_entries SET scope = ?1, kind = ?2, name = ?3, aliases = ?4, summary = ?5, body = ?6, fields = ?7, context_mode = ?8, updated_at = ?9 WHERE id = ?10",
                params![
                    scope,
                    kind,
                    str_of(&current, "name"),
                    current["aliases"].to_string(),
                    str_of(&current, "summary"),
                    str_of(&current, "body"),
                    current["fields"].to_string(),
                    context_mode(&current, "auto"),
                    iso_now(),
                    id,
                ],
            )?;
            load(conn, &id)
        })
    }

    pub fn delete_entry(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM lore_entries WHERE id = ?1", [id])?;
            conn.execute(
                "DELETE FROM lore_states WHERE subject_kind = 'entry' AND subject_id = ?1",
                [id],
            )?;
            Ok(Success { success: true })
        })
    }

    /// An entry this book can see with the same name or alias.
    pub fn find_entry_match(&self, project_id: &str, candidate: &Value) -> Result<Option<Value>> {
        let wanted = names(candidate);
        Ok(self
            .list_entries(project_id)?
            .into_iter()
            .find(|e| names(e).iter().any(|n| wanted.contains(n))))
    }

    /// Accept an entry proposal: returns the existing match instead of a duplicate.
    pub fn accept_entry_proposal(&self, project_id: &str, proposal: &Value) -> Result<Value> {
        if let Some(existing) = self.find_entry_match(project_id, proposal)? {
            return Ok(existing);
        }
        let mut data = proposal.clone();
        data["projectId"] = json!(project_id);
        self.create_entry(data)
    }
}

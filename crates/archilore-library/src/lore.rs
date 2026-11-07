//! Characters, locations, axioms, hooks, mentions, and app settings.
//! Character rows are inserted only by an explicit author action.

use crate::{iso_now, Library, LibraryError, Result, Success};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use uuid::Uuid;

fn text_of(value: &Value, key: &str, default: &str) -> String {
    match value.get(key) {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Null) | None => default.to_string(),
        Some(other) => other.to_string(),
    }
}

fn json_text(value: &Value, key: &str, default: &str) -> String {
    match value.get(key) {
        Some(Value::String(s)) => s.clone(),
        Some(other) if !other.is_null() => other.to_string(),
        _ => default.to_string(),
    }
}

/// `always` / `auto` / `never`: whether the co-writer brings this entry.
pub(crate) fn context_mode(value: &Value, default: &'static str) -> &'static str {
    match value.get("contextMode").and_then(Value::as_str) {
        Some("always") => "always",
        Some("auto") => "auto",
        Some("never") => "never",
        _ => default,
    }
}

pub(crate) fn parse_json(raw: String, fallback: Value) -> Value {
    serde_json::from_str(&raw).unwrap_or(fallback)
}

/// Lore a book can see: its own rows, plus rows that another book of the same
/// series marked as shared. `?1` is the book id. A standalone book has no
/// series, so the second branch never matches and it sees only its own rows.
pub(crate) const VISIBLE_TO_PROJECT: &str = "(project_id = ?1 OR (scope = 'series' AND project_id IN (SELECT p.id FROM projects p WHERE p.series_id = (SELECT q.series_id FROM projects q WHERE q.id = ?1))))";

fn series_of(conn: &Connection, project_id: &str) -> Result<Option<String>> {
    let row: Option<Option<String>> = conn
        .query_row(
            "SELECT series_id FROM projects WHERE id = ?1",
            [project_id],
            |row| row.get(0),
        )
        .optional()?;
    row.ok_or_else(|| LibraryError::Message("作品未找到".into()))
}

/// Lore always belongs to one book.
fn owning_project(data: &Value) -> Result<String> {
    data.get("projectId")
        .and_then(Value::as_str)
        .filter(|id| !id.is_empty())
        .map(str::to_string)
        .ok_or_else(|| LibraryError::Message("设定需要属于一本书".into()))
}

/// `series` is only possible while the book is in a series.
fn checked_scope(conn: &Connection, project_id: &str, requested: &str) -> Result<&'static str> {
    if requested != "series" {
        return Ok("project");
    }
    if series_of(conn, project_id)?.is_some() {
        Ok("series")
    } else {
        Err(LibraryError::Message(
            "这本书还不属于任何系列，设定只能留在本书".into(),
        ))
    }
}

fn flipped_scope(conn: &Connection, project_id: &str, current: &str) -> Result<&'static str> {
    checked_scope(conn, project_id, if current == "series" { "project" } else { "series" })
}

fn validate_node_link(conn: &Connection, project_id: &str, node_id: Option<&str>) -> Result<()> {
    if let Some(id) = node_id {
        let valid: bool = conn.query_row("SELECT EXISTS(SELECT 1 FROM outline_nodes WHERE id = ?1 AND project_id = ?2 AND deleted_at IS NULL)", params![id, project_id], |row| row.get(0))?;
        if !valid {
            return Err(LibraryError::Message("关联章节不属于当前作品".into()));
        }
    }
    Ok(())
}

fn node_title(conn: &Connection, id: Option<String>) -> Result<Option<String>> {
    let Some(id) = id.filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let title = conn
        .query_row(
            "SELECT title FROM outline_nodes WHERE id = ?1",
            [id],
            |row| row.get(0),
        )
        .optional()?;
    Ok(title)
}

pub(crate) fn map_character(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    let aliases: String = row.get(4)?;
    let personality: String = row.get(9)?;
    let weaknesses: String = row.get(12)?;
    let abilities: String = row.get(13)?;
    let constraints: String = row.get(14)?;
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "projectId": row.get::<_, String>(1)?,
        "scope": row.get::<_, String>(2)?,
        "name": row.get::<_, String>(3)?,
        "aliases": parse_json(aliases, json!([])),
        "role": row.get::<_, String>(5)?,
        "summary": row.get::<_, String>(6)?,
        "appearance": row.get::<_, String>(7)?,
        "visualAnchorPrompt": row.get::<_, String>(8)?,
        "personality": parse_json(personality, json!([])),
        "backstory": row.get::<_, String>(10)?,
        "motivation": row.get::<_, String>(11)?,
        "weaknesses": parse_json(weaknesses, json!([])),
        "abilities": parse_json(abilities, json!([])),
        "constraints": parse_json(constraints, json!([])),
        "currentState": {},
        "voiceConfig": row.get::<_, Option<String>>(15)?.and_then(|raw| serde_json::from_str::<Value>(&raw).ok()),
        "contextMode": row.get::<_, String>(16)?,
        "portraits": [],
        "relationships": [],
        "createdAt": row.get::<_, String>(17)?,
        "updatedAt": row.get::<_, String>(18)?,
    }))
}

pub(crate) const CHARACTER_SQL: &str = "SELECT id, project_id, scope, name, aliases, role, summary, appearance, visual_anchor_prompt, personality, backstory, motivation, weaknesses, abilities, constraints, voice_config, context_mode, created_at, updated_at FROM characters";

fn insert_character(conn: &Connection, data: &Value) -> Result<Value> {
    let name = text_of(data, "name", "").trim().to_string();
    if name.is_empty() {
        return Err(LibraryError::Message("角色名不能为空".into()));
    }
    let id = text_of(data, "id", "");
    let id = if id.is_empty() {
        Uuid::new_v4().to_string()
    } else {
        id
    };
    let project_id = owning_project(data)?;
    let scope = checked_scope(conn, &project_id, &text_of(data, "scope", "project"))?;
    let now = iso_now();
    conn.execute(
        "INSERT INTO characters (
            id, project_id, scope, name, aliases, role, summary, appearance,
            visual_anchor_prompt, personality, backstory, motivation, weaknesses, abilities,
            constraints, context_mode, voice_config, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?18)",
        params![
            id,
            project_id,
            scope,
            name,
            json_text(data, "aliases", "[]"),
            text_of(data, "role", "supporting"),
            text_of(data, "summary", ""),
            text_of(data, "appearance", ""),
            text_of(data, "visualAnchorPrompt", ""),
            json_text(data, "personality", "[]"),
            text_of(data, "backstory", ""),
            text_of(data, "motivation", ""),
            json_text(data, "weaknesses", "[]"),
            json_text(data, "abilities", "[]"),
            json_text(data, "constraints", "[]"),
            context_mode(data, "auto"),
            data.get("voiceConfig").filter(|v| !v.is_null()).map(Value::to_string),
            now,
        ],
    )?;
    load_character(conn, &id)
}

fn load_character(conn: &Connection, id: &str) -> Result<Value> {
    let mut stmt = conn.prepare(&format!("{CHARACTER_SQL} WHERE id = ?1"))?;
    let row = stmt.query_row([id], map_character).optional()?;
    row.ok_or_else(|| LibraryError::Message("角色未找到".into()))
}

fn map_location(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    let factions: String = row.get(8)?;
    let rules: String = row.get(9)?;
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "projectId": row.get::<_, String>(1)?,
        "scope": row.get::<_, String>(2)?,
        "name": row.get::<_, String>(3)?,
        "type": row.get::<_, String>(4)?,
        "summary": row.get::<_, String>(5)?,
        "description": row.get::<_, String>(6)?,
        "visualAnchorPrompt": row.get::<_, String>(7)?,
        "factions": parse_json(factions, json!([])),
        "rules": parse_json(rules, json!([])),
        "firstAppearanceNodeId": row.get::<_, Option<String>>(10)?,
        "createdAt": row.get::<_, String>(11)?,
        "updatedAt": row.get::<_, String>(12)?,
        "aliases": parse_json(row.get::<_, String>(13)?, json!([])),
        "parentId": row.get::<_, Option<String>>(14)?,
        "contextMode": row.get::<_, String>(15)?,
    }))
}

const LOCATION_SQL: &str = "SELECT id, project_id, scope, name, type, summary, description, visual_anchor_prompt, factions, rules, first_appearance_node_id, created_at, updated_at, aliases, parent_id, context_mode FROM locations";

fn insert_location(conn: &Connection, data: &Value) -> Result<Value> {
    let name = text_of(data, "name", "").trim().to_string();
    if name.is_empty() {
        return Err(LibraryError::Message("场景名不能为空".into()));
    }
    let id = Uuid::new_v4().to_string();
    let project_id = owning_project(data)?;
    let scope = checked_scope(conn, &project_id, &text_of(data, "scope", "project"))?;
    let now = iso_now();
    conn.execute(
        "INSERT INTO locations (
            id, project_id, scope, name, type, summary, description,
            visual_anchor_prompt, factions, rules, first_appearance_node_id, created_at, updated_at,
            aliases, parent_id, context_mode
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13, ?14, ?15)",
        params![
            id,
            project_id,
            scope,
            name,
            text_of(data, "type", "landmark"),
            text_of(data, "summary", ""),
            text_of(data, "description", ""),
            text_of(data, "visualAnchorPrompt", ""),
            json_text(data, "factions", "[]"),
            json_text(data, "rules", "[]"),
            data.get("firstAppearanceNodeId")
                .and_then(|v| v.as_str())
                .map(str::to_string),
            now,
            json_text(data, "aliases", "[]"),
            data.get("parentId").and_then(|v| v.as_str()),
            context_mode(data, "auto"),
        ],
    )?;
    let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE id = ?1"))?;
    stmt.query_row([id], map_location)
        .map_err(LibraryError::from)
}

fn map_axiom(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "projectId": row.get::<_, String>(1)?,
        "scope": row.get::<_, String>(2)?,
        "title": row.get::<_, String>(3)?,
        "content": row.get::<_, String>(4)?,
        "category": row.get::<_, String>(5)?,
        "enabled": row.get::<_, i64>(6)? != 0,
        "sortOrder": row.get::<_, i64>(7)?,
        "createdAt": row.get::<_, String>(8)?,
        "contextMode": row.get::<_, String>(9)?,
    }))
}

const AXIOM_SQL: &str = "SELECT id, project_id, scope, title, content, category, enabled, sort_order, created_at, context_mode FROM axioms";

impl Library {
    /// Characters this book can see. `currentState` is each one's latest
    /// state across the whole book (aspect → value).
    pub fn list_characters(&self, project_id: &str) -> Result<Vec<Value>> {
        let mut rows = self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{CHARACTER_SQL} WHERE {VISIBLE_TO_PROJECT} ORDER BY updated_at DESC"
            ))?;
            let rows = stmt
                .query_map(params![project_id], map_character)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let latest = self.state_as_of(project_id, "character", None)?;
        for row in &mut rows {
            if let Some(state) = row["id"].as_str().and_then(|id| latest.get(id)) {
                row["currentState"] = json!(state);
            }
        }
        Ok(rows)
    }

    pub fn create_character(&self, data: Value) -> Result<Value> {
        self.with_conn(|conn| insert_character(conn, &data))
    }

    pub fn update_character(&self, data: Value) -> Result<Value> {
        let id = text_of(&data, "id", "");
        if id.is_empty() {
            return Err(LibraryError::Message("缺少角色 id".into()));
        }
        self.with_conn(|conn| {
            let current_owner = load_character(conn, &id)?;
            let mut merged = current_owner.clone();
            if let (Some(dst), Some(src)) = (merged.as_object_mut(), data.as_object()) {
                for (key, value) in src {
                    if key != "id" {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            let now = iso_now();
            let owner = text_of(&current_owner, "projectId", "");
            let scope = checked_scope(conn, &owner, &text_of(&merged, "scope", "project"))?;
            conn.execute(
                "UPDATE characters SET
                    scope = ?1, name = ?2, aliases = ?3,
                    role = ?4, summary = ?5, appearance = ?6, visual_anchor_prompt = ?7,
                    personality = ?8, backstory = ?9, motivation = ?10, weaknesses = ?11,
                    abilities = ?12, constraints = ?13, context_mode = ?14, voice_config = ?15,
                    updated_at = ?16
                 WHERE id = ?17",
                params![
                    scope,
                    text_of(&merged, "name", ""),
                    json_text(&merged, "aliases", "[]"),
                    text_of(&merged, "role", "supporting"),
                    text_of(&merged, "summary", ""),
                    text_of(&merged, "appearance", ""),
                    text_of(&merged, "visualAnchorPrompt", ""),
                    json_text(&merged, "personality", "[]"),
                    text_of(&merged, "backstory", ""),
                    text_of(&merged, "motivation", ""),
                    json_text(&merged, "weaknesses", "[]"),
                    json_text(&merged, "abilities", "[]"),
                    json_text(&merged, "constraints", "[]"),
                    context_mode(&merged, "auto"),
                    merged
                        .get("voiceConfig")
                        .filter(|v| !v.is_null())
                        .map(Value::to_string),
                    now,
                    id,
                ],
            )?;
            load_character(conn, &id)
        })
    }

    pub fn delete_character(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM characters WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    /// Characters this book can see whose name or alias contains `query`.
    pub fn search_characters(&self, project_id: &str, query: &str) -> Result<Vec<Value>> {
        let escaped = query
            .replace('\\', "\\\\")
            .replace('%', "\\%")
            .replace('_', "\\_");
        let like = format!("%{escaped}%");
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{CHARACTER_SQL} WHERE {VISIBLE_TO_PROJECT} AND (name LIKE ?2 ESCAPE '\\' OR aliases LIKE ?2 ESCAPE '\\') ORDER BY updated_at DESC"
            ))?;
            let rows = stmt
                .query_map(params![project_id, like], map_character)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn toggle_character_scope(&self, id: &str) -> Result<Value> {
        self.with_conn(|conn| {
            let current = load_character(conn, id)?;
            let next = flipped_scope(
                conn,
                &text_of(&current, "projectId", ""),
                &text_of(&current, "scope", "project"),
            )?;
            conn.execute(
                "UPDATE characters SET scope = ?1, updated_at = ?2 WHERE id = ?3",
                params![next, iso_now(), id],
            )?;
            load_character(conn, id)
        })
    }

    pub fn find_character_match(
        &self,
        project_id: &str,
        proposal: &Value,
    ) -> Result<Option<Value>> {
        self.with_conn(|conn| find_character(conn, project_id, proposal))
    }

    /// Recheck disambiguation and commit the character and its relationships together.
    pub fn accept_character_proposal(
        &self,
        project_id: &str,
        proposal: &Value,
    ) -> Result<Value> {
        self.transaction(|conn| {
            if let Some(existing) = find_character(conn, project_id, proposal)? { return Ok(existing); }
            let mut data = proposal.clone();
            let obj = data.as_object_mut().ok_or_else(|| LibraryError::Message("人物提议格式无效".into()))?;
            obj.remove("id");
            obj.insert("projectId".into(), json!(project_id));
            obj.insert("scope".into(), json!("project"));
            let created = insert_character(conn, &data)?;
            if let Some(rels) = proposal.get("relationToActiveCharacters").and_then(Value::as_array) {
                for rel in rels {
                    let name = text_of(rel, "targetCharacterName", "");
                    let target = find_character(conn, project_id, &json!({"name": name}))?
                        .ok_or_else(|| LibraryError::Message(format!("关系中的人物“{name}”尚未确认，请先核对人物提议")))?;
                    if target["id"] == created["id"] { return Err(LibraryError::Message("人物关系不能指向自身".into())); }
                    conn.execute("INSERT INTO relationships (id, project_id, source_id, target_id, type, description, affinity) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0)", params![Uuid::new_v4().to_string(), project_id, created["id"].as_str(), target["id"].as_str(), text_of(rel,"relationType","custom"), text_of(rel,"description", "")])?;
                }
            }
            Ok(created)
        })
    }

    pub fn list_locations(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{LOCATION_SQL} WHERE {VISIBLE_TO_PROJECT} ORDER BY updated_at DESC"
            ))?;
            let rows = stmt
                .query_map(params![project_id], map_location)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_location(&self, data: Value) -> Result<Value> {
        self.with_conn(|conn| insert_location(conn, &data))
    }

    pub fn update_location(&self, data: Value) -> Result<Value> {
        let id = text_of(&data, "id", "");
        if id.is_empty() {
            return Err(LibraryError::Message("缺少场景 id".into()));
        }
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE id = ?1"))?;
            let mut current = stmt
                .query_row([&id], map_location)
                .optional()?
                .ok_or_else(|| LibraryError::Message("场景未找到".into()))?;
            if let (Some(dst), Some(src)) = (current.as_object_mut(), data.as_object()) {
                for (key, value) in src {
                    if key != "id" {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            let scope = checked_scope(
                conn,
                &text_of(&current, "projectId", ""),
                &text_of(&current, "scope", "project"),
            )?;
            conn.execute(
                "UPDATE locations SET
                    scope = ?1, name = ?2, type = ?3, summary = ?4, description = ?5,
                    visual_anchor_prompt = ?6, factions = ?7, rules = ?8,
                    first_appearance_node_id = ?9, updated_at = ?10,
                    aliases = ?12, parent_id = ?13, context_mode = ?14
                 WHERE id = ?11",
                params![
                    scope,
                    text_of(&current, "name", ""),
                    text_of(&current, "type", "landmark"),
                    text_of(&current, "summary", ""),
                    text_of(&current, "description", ""),
                    text_of(&current, "visualAnchorPrompt", ""),
                    json_text(&current, "factions", "[]"),
                    json_text(&current, "rules", "[]"),
                    current
                        .get("firstAppearanceNodeId")
                        .and_then(|v| v.as_str()),
                    iso_now(),
                    id,
                    json_text(&current, "aliases", "[]"),
                    current
                        .get("parentId")
                        .and_then(|v| v.as_str())
                        .filter(|p| *p != id),
                    context_mode(&current, "auto"),
                ],
            )?;
            let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE id = ?1"))?;
            stmt.query_row([id], map_location)
                .map_err(LibraryError::from)
        })
    }

    pub fn delete_location(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM locations WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    pub fn toggle_location_scope(&self, id: &str) -> Result<Value> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE id = ?1"))?;
            let current = stmt
                .query_row([id], map_location)
                .optional()?
                .ok_or_else(|| LibraryError::Message("场景未找到".into()))?;
            let next = flipped_scope(
                conn,
                &text_of(&current, "projectId", ""),
                &text_of(&current, "scope", "project"),
            )?;
            conn.execute(
                "UPDATE locations SET scope = ?1, updated_at = ?2 WHERE id = ?3",
                params![next, iso_now(), id],
            )?;
            let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE id = ?1"))?;
            stmt.query_row([id], map_location)
                .map_err(LibraryError::from)
        })
    }

    pub fn find_location_match(&self, project_id: &str, name: &str) -> Result<Option<Value>> {
        self.with_conn(|conn| find_location(conn, project_id, name))
    }

    pub fn accept_location_proposal(
        &self,
        project_id: &str,
        proposal: &Value,
    ) -> Result<Value> {
        self.transaction(|conn| {
            if let Some(existing) = find_location(conn, project_id, &text_of(proposal, "name", ""))?
            {
                return Ok(existing);
            }
            let mut data = proposal.clone();
            let obj = data
                .as_object_mut()
                .ok_or_else(|| LibraryError::Message("地点提议格式无效".into()))?;
            obj.insert("projectId".into(), json!(project_id));
            obj.insert("scope".into(), json!("project"));
            insert_location(conn, &data)
        })
    }

    pub fn list_relationships(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                &format!("SELECT id, project_id, source_id, target_id, type, description, affinity, scope
                 FROM relationships WHERE {VISIBLE_TO_PROJECT}"),
            )?;
            let rows = stmt
                .query_map([project_id], |row| {
                    Ok(json!({
                        "id": row.get::<_, String>(0)?,
                        "projectId": row.get::<_, String>(1)?,
                        "sourceId": row.get::<_, String>(2)?,
                        "targetId": row.get::<_, String>(3)?,
                        "type": row.get::<_, String>(4)?,
                        "description": row.get::<_, String>(5)?,
                        "affinity": row.get::<_, i64>(6)?,
                        "scope": row.get::<_, String>(7)?,
                    }))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn list_axioms(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{AXIOM_SQL} WHERE {VISIBLE_TO_PROJECT} ORDER BY sort_order ASC"
            ))?;
            let rows = stmt
                .query_map(params![project_id], map_axiom)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_axiom(&self, data: Value) -> Result<Value> {
        self.with_conn(|conn| {
            let title = text_of(&data, "title", "").trim().to_string();
            if title.is_empty() {
                return Err(LibraryError::Message("规则标题不能为空".into()));
            }
            let id = Uuid::new_v4().to_string();
            let project_id = owning_project(&data)?;
            let scope = checked_scope(conn, &project_id, &text_of(&data, "scope", "project"))?;
            let enabled = data.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
            conn.execute(
                "INSERT INTO axioms (id, project_id, scope, title, content, category, enabled, sort_order, created_at, context_mode)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    id,
                    project_id,
                    scope,
                    title,
                    text_of(&data, "content", ""),
                    text_of(&data, "category", "custom"),
                    if enabled { 1 } else { 0 },
                    data.get("sortOrder").and_then(|v| v.as_i64()).unwrap_or(0),
                    iso_now(),
                    context_mode(&data, "always"),
                ],
            )?;
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            stmt.query_row([id], map_axiom).map_err(LibraryError::from)
        })
    }

    pub fn update_axiom(&self, data: Value) -> Result<Value> {
        let id = text_of(&data, "id", "");
        if id.is_empty() {
            return Err(LibraryError::Message("缺少规则 id".into()));
        }
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            let mut current = stmt
                .query_row([&id], map_axiom)
                .optional()?
                .ok_or_else(|| LibraryError::Message("规则未找到".into()))?;
            if let (Some(dst), Some(src)) = (current.as_object_mut(), data.as_object()) {
                for (key, value) in src {
                    if key != "id" {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            let enabled = current.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
            let scope = checked_scope(
                conn,
                &text_of(&current, "projectId", ""),
                &text_of(&current, "scope", "project"),
            )?;
            conn.execute(
                "UPDATE axioms SET scope = ?1, title = ?2, content = ?3, category = ?4, enabled = ?5, sort_order = ?6, context_mode = ?8 WHERE id = ?7",
                params![
                    scope,
                    text_of(&current, "title", ""),
                    text_of(&current, "content", ""),
                    text_of(&current, "category", "custom"),
                    if enabled { 1 } else { 0 },
                    current.get("sortOrder").and_then(|v| v.as_i64()).unwrap_or(0),
                    id,
                    context_mode(&current, "always"),
                ],
            )?;
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            stmt.query_row([id], map_axiom).map_err(LibraryError::from)
        })
    }

    pub fn delete_axiom(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM axioms WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    pub fn toggle_axiom_scope(&self, id: &str) -> Result<Value> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            let current = stmt
                .query_row([id], map_axiom)
                .optional()?
                .ok_or_else(|| LibraryError::Message("规则未找到".into()))?;
            let next = flipped_scope(
                conn,
                &text_of(&current, "projectId", ""),
                &text_of(&current, "scope", "project"),
            )?;
            conn.execute(
                "UPDATE axioms SET scope = ?1 WHERE id = ?2",
                params![next, id],
            )?;
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            stmt.query_row([id], map_axiom).map_err(LibraryError::from)
        })
    }

    pub fn list_hooks(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, project_id, title, content, category, importance, status,
                        planted_node_id, expected_node_id, resolved_node_id, breadcrumbs,
                        resolution_notes, created_at, updated_at, entity_ids
                 FROM threads WHERE project_id = ?1 ORDER BY updated_at DESC",
            )?;
            let raw = stmt
                .query_map([project_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, String>(5)?,
                        row.get::<_, String>(6)?,
                        row.get::<_, Option<String>>(7)?,
                        row.get::<_, Option<String>>(8)?,
                        row.get::<_, Option<String>>(9)?,
                        row.get::<_, String>(10)?,
                        row.get::<_, String>(11)?,
                        row.get::<_, String>(12)?,
                        row.get::<_, String>(13)?,
                        row.get::<_, String>(14)?,
                    ))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            let mut hooks = Vec::new();
            for row in raw {
                let planted_title = node_title(conn, row.7.clone())?;
                let expected_title = node_title(conn, row.8.clone())?;
                let resolved_title = node_title(conn, row.9.clone())?;
                hooks.push(json!({
                    "id": row.0,
                    "projectId": row.1,
                    "title": row.2,
                    "content": row.3,
                    "category": row.4,
                    "importance": row.5,
                    "status": row.6,
                    "plantedNodeId": row.7,
                    "plantedNodeTitle": planted_title,
                    "expectedNodeId": row.8,
                    "expectedNodeTitle": expected_title,
                    "resolvedNodeId": row.9,
                    "resolvedNodeTitle": resolved_title,
                    "breadcrumbs": parse_json(row.10, json!([])),
                    "resolutionNotes": row.11,
                    "createdAt": row.12,
                    "updatedAt": row.13,
                    "entityIds": parse_json(row.14, json!([])),
                }));
            }
            Ok(hooks)
        })
    }

    pub fn create_hook(&self, data: Value) -> Result<Value> {
        let title = text_of(&data, "title", "").trim().to_string();
        if title.is_empty() {
            return Err(LibraryError::Message("伏笔标题不能为空".into()));
        }
        let project_id = text_of(&data, "projectId", "");
        if project_id.is_empty() {
            return Err(LibraryError::Message("缺少作品".into()));
        }
        let id = Uuid::new_v4().to_string();
        let now = iso_now();
        self.transaction(|conn| {
            validate_node_link(conn, &project_id, data.get("plantedNodeId").and_then(Value::as_str))?;
            validate_node_link(conn, &project_id, data.get("expectedNodeId").and_then(Value::as_str))?;
            conn.execute(
                "INSERT INTO threads (
                    id, project_id, title, content, category, importance, status,
                    planted_node_id, expected_node_id, breadcrumbs, resolution_notes, created_at, updated_at,
                    entity_ids
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'planted', ?7, ?8, '[]', '', ?9, ?9, ?10)",
                params![
                    id,
                    project_id,
                    title,
                    text_of(&data, "content", ""),
                    text_of(&data, "category", "main_mystery"),
                    text_of(&data, "importance", "major"),
                    data.get("plantedNodeId").and_then(|v| v.as_str()),
                    data.get("expectedNodeId").and_then(|v| v.as_str()),
                    now,
                    json_text(&data, "entityIds", "[]"),
                ],
            )?;
            Ok(json!({ "success": true, "id": id }))
        })
    }

    pub fn update_hook(&self, data: Value) -> Result<Success> {
        let id = text_of(&data, "id", "");
        if id.is_empty() {
            return Err(LibraryError::Message("缺少伏笔 id".into()));
        }
        self.transaction(|conn| {
            let project: String = conn.query_row(
                "SELECT project_id FROM threads WHERE id = ?1",
                [&id],
                |r| r.get(0),
            )?;
            for (field, column) in [
                ("plantedNodeId", "planted_node_id"),
                ("expectedNodeId", "expected_node_id"),
                ("resolvedNodeId", "resolved_node_id"),
            ] {
                if let Some(value) = data.get(field) {
                    if !value.is_null() && !value.is_string() {
                        return Err(LibraryError::Message("关联章节格式无效".into()));
                    }
                    validate_node_link(conn, &project, value.as_str())?;
                    conn.execute(
                        &format!(
                            "UPDATE threads SET {column} = ?1, updated_at = ?2 WHERE id = ?3"
                        ),
                        params![value.as_str(), iso_now(), id],
                    )?;
                }
            }

            if let Some(title) = data.get("title").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE threads SET title = ?1, updated_at = ?2 WHERE id = ?3",
                    params![title, iso_now(), id],
                )?;
            }
            if let Some(content) = data.get("content").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE threads SET content = ?1, updated_at = ?2 WHERE id = ?3",
                    params![content, iso_now(), id],
                )?;
            }
            if let Some(category) = data.get("category").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE threads SET category = ?1, updated_at = ?2 WHERE id = ?3",
                    params![category, iso_now(), id],
                )?;
            }
            if let Some(importance) = data.get("importance").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE threads SET importance = ?1, updated_at = ?2 WHERE id = ?3",
                    params![importance, iso_now(), id],
                )?;
            }
            if let Some(status) = data.get("status").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE threads SET status = ?1, updated_at = ?2 WHERE id = ?3",
                    params![status, iso_now(), id],
                )?;
            }
            if let Some(ids) = data.get("entityIds").filter(|v| v.is_array()) {
                conn.execute(
                    "UPDATE threads SET entity_ids = ?1, updated_at = ?2 WHERE id = ?3",
                    params![ids.to_string(), iso_now(), id],
                )?;
            }
            if data.get("resolutionNotes").is_some() {
                conn.execute(
                    "UPDATE threads SET resolution_notes = ?1, updated_at = ?2 WHERE id = ?3",
                    params![text_of(&data, "resolutionNotes", ""), iso_now(), id],
                )?;
            }
            Ok(Success { success: true })
        })
    }

    pub fn delete_hook(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM threads WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    pub fn add_hook_breadcrumb(&self, id: &str, node_id: &str, note: &str) -> Result<Value> {
        self.transaction(|conn| {
            let project: String = conn.query_row("SELECT project_id FROM threads WHERE id = ?1", [id], |r| r.get(0))?;
            validate_node_link(conn, &project, Some(node_id))?;
            let raw: String = conn
                .query_row(
                    "SELECT breadcrumbs FROM threads WHERE id = ?1",
                    [id],
                    |row| row.get(0),
                )
                .optional()?
                .ok_or_else(|| LibraryError::Message("伏笔未找到".into()))?;
            let mut crumbs = parse_json(raw, json!([]));
            let title = node_title(conn, Some(node_id.to_string()))?;
            if let Some(arr) = crumbs.as_array_mut() {
                arr.push(json!({
                    "nodeId": node_id,
                    "nodeTitle": title,
                    "note": note,
                    "createdAt": iso_now(),
                }));
            }
            let now = iso_now();
            conn.execute(
                "UPDATE threads SET breadcrumbs = ?1, status = CASE WHEN status = 'planted' THEN 'hinted' ELSE status END, updated_at = ?2 WHERE id = ?3",
                params![crumbs.to_string(), now, id],
            )?;
            Ok(json!({ "success": true, "breadcrumbs": crumbs }))
        })
    }

    pub fn resolve_hook(
        &self,
        id: &str,
        resolved_node_id: &str,
        notes: Option<&str>,
    ) -> Result<Success> {
        self.transaction(|conn| {
            let project: String = conn.query_row("SELECT project_id FROM threads WHERE id = ?1", [id], |r| r.get(0))?;
            validate_node_link(conn, &project, Some(resolved_node_id))?;
            conn.execute(
                "UPDATE threads SET status = 'resolved', resolved_node_id = ?1, resolution_notes = COALESCE(?2, resolution_notes), updated_at = ?3 WHERE id = ?4",
                params![resolved_node_id, notes, iso_now(), id],
            )?;
            Ok(Success { success: true })
        })
    }

    /// Foreshadowing seen as plants and payoffs of threads. A plant's id is
    /// its thread id; a payoff's id is `{thread}:payoff` and links the plant.
    pub fn list_foreshadowing(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| foreshadowing_rows(conn, project_id, None))
    }

    /// Accept a plant (opens a thread) or a payoff (resolves one).
    pub fn accept_foreshadowing(&self, project_id: &str, proposal: &Value) -> Result<Value> {
        let description = text_of(proposal, "description", "").trim().to_string();
        let node_id = text_of(proposal, "nodeId", "");
        self.require_node(project_id, &node_id)?;
        let action = text_of(proposal, "action", "plant");
        if description.is_empty() || !["plant", "payoff"].contains(&action.as_str()) {
            return Err(LibraryError::Message("伏笔内容或操作无效".into()));
        }
        self.transaction(|conn| {
            let now = iso_now();
            if action == "payoff" {
                let linked = proposal
                    .get("linkedForeshadowId")
                    .and_then(Value::as_str)
                    .map(|id| id.trim_end_matches(":payoff"))
                    .unwrap_or("");
                let changed = conn.execute(
                    "UPDATE threads SET status = 'resolved', resolved_node_id = ?1, resolution_notes = ?2, updated_at = ?3
                     WHERE id = ?4 AND project_id = ?5 AND status != 'resolved'",
                    params![node_id, description, now, linked, project_id],
                )?;
                if changed != 1 {
                    return Err(LibraryError::Message("待回收的伏笔不属于当前作品".into()));
                }
                return Ok(json!({"id": format!("{linked}:payoff")}));
            }
            let id = Uuid::new_v4().to_string();
            let title: String = description.chars().take(24).collect();
            conn.execute(
                "INSERT INTO threads (id, project_id, title, content, category, importance, status, planted_node_id, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 'chekhov_gun', 'minor', 'planted', ?5, ?6, ?6)",
                params![id, project_id, title, description, node_id, now],
            )?;
            Ok(json!({"id": id}))
        })
    }

    pub fn list_mentions(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, project_id, node_id, name, note, status
                 FROM pending_mentions WHERE project_id = ?1 AND status = 'pending' ORDER BY created_at DESC",
            )?;
            let rows = stmt
                .query_map([project_id], |row| {
                    Ok(json!({
                        "id": row.get::<_, String>(0)?,
                        "projectId": row.get::<_, String>(1)?,
                        "nodeId": row.get::<_, Option<String>>(2)?,
                        "name": row.get::<_, String>(3)?,
                        "note": row.get::<_, String>(4)?,
                        "status": row.get::<_, String>(5)?,
                    }))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn dismiss_mention(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE pending_mentions SET status = 'dismissed', updated_at = ?1 WHERE id = ?2",
                params![iso_now(), id],
            )?;
            Ok(Success { success: true })
        })
    }

    pub fn note_mention(&self, data: &Value) -> Result<Value> {
        let project_id = text_of(data, "projectId", "");
        let name = text_of(data, "name", "").trim().to_string();
        if project_id.is_empty() || name.is_empty() {
            return Err(LibraryError::Message("缺少作品或名字".into()));
        }
        if !(2..=12).contains(&name.encode_utf16().count()) {
            return Ok(json!({"success":true,"mention":null}));
        }
        let id = Uuid::new_v4().to_string();
        let now = iso_now();
        self.transaction(|conn| {
            validate_node_link(conn, &project_id, data.get("nodeId").and_then(Value::as_str))?;
            if find_character(conn, &project_id, &json!({"name":name}))?.is_some() {
                return Ok(json!({"success":true,"mention":null}));
            }
            if let Some((existing, status)) = conn.query_row("SELECT id, status FROM pending_mentions WHERE project_id = ?1 AND name = ?2", params![project_id, name], |r| Ok((r.get::<_,String>(0)?, r.get::<_,String>(1)?))).optional()? {
                return Ok(json!({"success":true,"mention":if status=="pending" {json!({"id":existing,"name":name})} else {Value::Null}}));
            }

            conn.execute(
                "INSERT INTO pending_mentions (id, project_id, node_id, name, note, status, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 'pending', ?6, ?6)",
                params![
                    id,
                    project_id,
                    data.get("nodeId").and_then(|v| v.as_str()),
                    name,
                    text_of(data, "note", ""),
                    now,
                ],
            )?;
            Ok(json!({
                "success": true,
                "mention": { "id": id, "name": name }
            }))
        })
    }

    pub fn get_setting(&self, key: &str) -> Result<Value> {
        self.with_conn(|conn| {
            let raw: Option<String> = conn
                .query_row(
                    "SELECT value FROM app_settings WHERE key = ?1",
                    [key],
                    |row| row.get(0),
                )
                .optional()?;
            Ok(match raw {
                Some(text) => serde_json::from_str(&text).unwrap_or(Value::String(text)),
                None => Value::Null,
            })
        })
    }

    pub fn set_setting(&self, key: &str, value: &Value) -> Result<Success> {
        let stored = value.to_string();
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                params![key, stored, iso_now()],
            )?;
            Ok(Success { success: true })
        })
    }

    pub fn accept_outline_deletion(&self, project_id: &str, node_id: &str) -> Result<Value> {
        let title = self.with_conn(|conn| {
            conn.query_row(
                "SELECT title FROM outline_nodes WHERE id = ?1 AND project_id = ?2 AND deleted_at IS NULL",
                params![node_id, project_id],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(LibraryError::from)
        })?;
        let Some(title) = title else {
            return Ok(json!({ "deleted": false, "title": "" }));
        };
        self.trash_outline_node(node_id)?;
        Ok(json!({ "deleted": true, "title": title }))
    }
}

fn names(value: &Value) -> Vec<String> {
    let mut names = vec![text_of(value, "name", "").trim().to_lowercase()];
    if let Some(aliases) = value.get("aliases").and_then(Value::as_array) {
        names.extend(
            aliases
                .iter()
                .filter_map(Value::as_str)
                .map(|s| s.trim().to_lowercase()),
        );
    }
    names.retain(|name| !name.is_empty());
    names
}

fn find_character(conn: &Connection, project_id: &str, proposal: &Value) -> Result<Option<Value>> {
    series_of(conn, project_id)?;
    let wanted = names(proposal);
    let mut stmt = conn.prepare(&format!("{CHARACTER_SQL} WHERE {VISIBLE_TO_PROJECT}"))?;
    for row in stmt.query_map(params![project_id], map_character)? {
        let row = row?;
        if names(&row).iter().any(|name| wanted.contains(name)) {
            return Ok(Some(row));
        }
    }
    Ok(None)
}

fn find_location(conn: &Connection, project_id: &str, name: &str) -> Result<Option<Value>> {
    series_of(conn, project_id)?;
    let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE {VISIBLE_TO_PROJECT}"))?;
    for row in stmt.query_map(params![project_id], map_location)? {
        let row = row?;
        if names(&row).contains(&name.trim().to_lowercase()) {
            return Ok(Some(row));
        }
    }
    Ok(None)
}

/// Plants and payoffs of a book's threads, optionally for one chapter.
pub(crate) fn foreshadowing_rows(
    conn: &Connection,
    project_id: &str,
    node_id: Option<&str>,
) -> Result<Vec<Value>> {
    let mut stmt = conn.prepare(
        "SELECT t.id, t.title, t.content, t.status, t.planted_node_id, t.resolved_node_id, t.resolution_notes, t.created_at, t.updated_at
         FROM threads t WHERE t.project_id = ?1 ORDER BY t.created_at, t.id",
    )?;
    let live = |conn: &Connection, id: &Option<String>| -> Result<bool> {
        Ok(match id {
            Some(id) => conn
                .query_row(
                    "SELECT 1 FROM outline_nodes WHERE id = ?1 AND deleted_at IS NULL",
                    [id],
                    |_| Ok(()),
                )
                .optional()?
                .is_some(),
            None => false,
        })
    };
    let rows = stmt
        .query_map([project_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Option<String>>(4)?,
                r.get::<_, Option<String>>(5)?,
                r.get::<_, String>(6)?,
                r.get::<_, String>(7)?,
                r.get::<_, String>(8)?,
            ))
        })?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    let mut out = Vec::new();
    for (id, title, content, status, planted, resolved, notes, created, updated) in rows {
        let text = if content.trim().is_empty() { title.clone() } else { content.clone() };
        if live(conn, &planted)? && node_id.is_none_or(|n| planted.as_deref() == Some(n)) {
            out.push(json!({"id": id, "nodeId": planted, "description": text, "type": "plant", "linkedId": null, "resolved": status == "resolved", "createdAt": created}));
        }
        if status == "resolved"
            && live(conn, &resolved)?
            && node_id.is_none_or(|n| resolved.as_deref() == Some(n))
        {
            let note = if notes.trim().is_empty() { text.clone() } else { notes.clone() };
            out.push(json!({"id": format!("{id}:payoff"), "nodeId": resolved, "description": note, "type": "payoff", "linkedId": id, "resolved": true, "createdAt": updated}));
        }
    }
    Ok(out)
}

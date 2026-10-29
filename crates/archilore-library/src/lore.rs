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

fn parse_json(raw: String, fallback: Value) -> Value {
    serde_json::from_str(&raw).unwrap_or(fallback)
}

fn workspace_of(conn: &Connection, project_id: &str) -> Result<String> {
    let ws: Option<String> = conn
        .query_row(
            "SELECT workspace_id FROM projects WHERE id = ?1",
            [project_id],
            |row| row.get(0),
        )
        .optional()?;
    ws.ok_or_else(|| LibraryError::Message("作品未找到".into()))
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
    let aliases: String = row.get(5)?;
    let personality: String = row.get(10)?;
    let weaknesses: String = row.get(13)?;
    let abilities: String = row.get(14)?;
    let constraints: String = row.get(15)?;
    let current_state: String = row.get(16)?;
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "projectId": row.get::<_, Option<String>>(1)?,
        "workspaceId": row.get::<_, String>(2)?,
        "scope": row.get::<_, String>(3)?,
        "name": row.get::<_, String>(4)?,
        "aliases": parse_json(aliases, json!([])),
        "role": row.get::<_, String>(6)?,
        "summary": row.get::<_, String>(7)?,
        "appearance": row.get::<_, String>(8)?,
        "visualAnchorPrompt": row.get::<_, String>(9)?,
        "personality": parse_json(personality, json!([])),
        "backstory": row.get::<_, String>(11)?,
        "motivation": row.get::<_, String>(12)?,
        "weaknesses": parse_json(weaknesses, json!([])),
        "abilities": parse_json(abilities, json!([])),
        "constraints": parse_json(constraints, json!([])),
        "currentState": parse_json(current_state, json!({})),
        "voiceConfig": row.get::<_, Option<String>>(17)?.and_then(|raw| serde_json::from_str::<Value>(&raw).ok()),
        "portraits": [],
        "relationships": [],
        "createdAt": row.get::<_, String>(18)?,
        "updatedAt": row.get::<_, String>(19)?,
    }))
}

pub(crate) const CHARACTER_SQL: &str = "SELECT id, project_id, workspace_id, scope, name, aliases, role, summary, appearance, visual_anchor_prompt, personality, backstory, motivation, weaknesses, abilities, constraints, current_state, voice_config, created_at, updated_at FROM characters";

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
    let project_id = data
        .get("projectId")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let workspace_id = if let Some(pid) = project_id.as_deref() {
        workspace_of(conn, pid)?
    } else if let Some(ws) = data.get("workspaceId").and_then(|v| v.as_str()) {
        ws.to_string()
    } else {
        "default".into()
    };
    let now = iso_now();
    conn.execute(
        "INSERT INTO characters (
            id, project_id, workspace_id, scope, name, aliases, role, summary, appearance,
            visual_anchor_prompt, personality, backstory, motivation, weaknesses, abilities,
            constraints, current_state, voice_config, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?19)",
        params![
            id,
            project_id,
            workspace_id,
            text_of(data, "scope", "project"),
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
            json_text(data, "currentState", "{}"),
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
    let factions: String = row.get(9)?;
    let rules: String = row.get(10)?;
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "projectId": row.get::<_, Option<String>>(1)?,
        "workspaceId": row.get::<_, String>(2)?,
        "scope": row.get::<_, String>(3)?,
        "name": row.get::<_, String>(4)?,
        "type": row.get::<_, String>(5)?,
        "summary": row.get::<_, String>(6)?,
        "description": row.get::<_, String>(7)?,
        "visualAnchorPrompt": row.get::<_, String>(8)?,
        "factions": parse_json(factions, json!([])),
        "rules": parse_json(rules, json!([])),
        "firstAppearanceNodeId": row.get::<_, Option<String>>(11)?,
        "createdAt": row.get::<_, String>(12)?,
        "updatedAt": row.get::<_, String>(13)?,
    }))
}

const LOCATION_SQL: &str = "SELECT id, project_id, workspace_id, scope, name, type, summary, description, visual_anchor_prompt, factions, rules, first_appearance_node_id, created_at, updated_at FROM locations";

fn insert_location(conn: &Connection, data: &Value) -> Result<Value> {
    let name = text_of(data, "name", "").trim().to_string();
    if name.is_empty() {
        return Err(LibraryError::Message("场景名不能为空".into()));
    }
    let id = Uuid::new_v4().to_string();
    let project_id = data
        .get("projectId")
        .and_then(|v| v.as_str())
        .map(str::to_string);
    let workspace_id = if let Some(pid) = project_id.as_deref() {
        workspace_of(conn, pid)?
    } else if let Some(ws) = data.get("workspaceId").and_then(|v| v.as_str()) {
        ws.to_string()
    } else {
        "default".into()
    };
    let now = iso_now();
    conn.execute(
        "INSERT INTO locations (
            id, project_id, workspace_id, scope, name, type, summary, description,
            visual_anchor_prompt, factions, rules, first_appearance_node_id, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13)",
        params![
            id,
            project_id,
            workspace_id,
            text_of(data, "scope", "project"),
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
        ],
    )?;
    let mut stmt = conn.prepare(&format!("{LOCATION_SQL} WHERE id = ?1"))?;
    stmt.query_row([id], map_location)
        .map_err(LibraryError::from)
}

fn map_axiom(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
        "id": row.get::<_, String>(0)?,
        "projectId": row.get::<_, Option<String>>(1)?,
        "workspaceId": row.get::<_, String>(2)?,
        "scope": row.get::<_, String>(3)?,
        "title": row.get::<_, String>(4)?,
        "content": row.get::<_, String>(5)?,
        "category": row.get::<_, String>(6)?,
        "enabled": row.get::<_, i64>(7)? != 0,
        "sortOrder": row.get::<_, i64>(8)?,
        "createdAt": row.get::<_, String>(9)?,
    }))
}

const AXIOM_SQL: &str = "SELECT id, project_id, workspace_id, scope, title, content, category, enabled, sort_order, created_at FROM axioms";

impl Library {
    pub fn list_characters(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let ws = workspace_of(conn, project_id)?;
            let mut stmt = conn.prepare(&format!(
                "{CHARACTER_SQL} WHERE project_id = ?1 OR (workspace_id = ?2 AND scope = 'universe') ORDER BY updated_at DESC"
            ))?;
            let rows = stmt
                .query_map(params![project_id, ws], map_character)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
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
            let current = load_character(conn, &id)?;
            let mut merged = current;
            if let (Some(dst), Some(src)) = (merged.as_object_mut(), data.as_object()) {
                for (key, value) in src {
                    if key != "id" {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            let now = iso_now();
            conn.execute(
                "UPDATE characters SET
                    project_id = ?1, workspace_id = ?2, scope = ?3, name = ?4, aliases = ?5,
                    role = ?6, summary = ?7, appearance = ?8, visual_anchor_prompt = ?9,
                    personality = ?10, backstory = ?11, motivation = ?12, weaknesses = ?13,
                    abilities = ?14, constraints = ?15, current_state = ?16, voice_config = ?17,
                    updated_at = ?18
                 WHERE id = ?19",
                params![
                    merged.get("projectId").and_then(|v| v.as_str()),
                    workspace_for_data(conn, &merged)?,
                    text_of(&merged, "scope", "project"),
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
                    json_text(&merged, "currentState", "{}"),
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

    pub fn search_characters(&self, query: &str) -> Result<Vec<Value>> {
        let like = format!("%{query}%");
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{CHARACTER_SQL} WHERE name LIKE ?1 OR aliases LIKE ?1 ORDER BY updated_at DESC"
            ))?;
            let rows = stmt
                .query_map(params![like], map_character)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn toggle_character_scope(&self, id: &str) -> Result<Value> {
        self.with_conn(|conn| {
            let current = load_character(conn, id)?;
            let next = if current.get("scope").and_then(|v| v.as_str()) == Some("universe") {
                "project"
            } else {
                "universe"
            };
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
        _workspace_id: Option<&str>,
        proposal: &Value,
    ) -> Result<Value> {
        self.transaction(|conn| {
            if let Some(existing) = find_character(conn, project_id, proposal)? { return Ok(existing); }
            let mut data = proposal.clone();
            let obj = data.as_object_mut().ok_or_else(|| LibraryError::Message("人物提议格式无效".into()))?;
            obj.remove("id");
            obj.insert("projectId".into(), json!(project_id));
            obj.insert("workspaceId".into(), json!(workspace_of(conn, project_id)?));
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
            let ws = workspace_of(conn, project_id)?;
            let mut stmt = conn.prepare(&format!(
                "{LOCATION_SQL} WHERE project_id = ?1 OR (workspace_id = ?2 AND scope = 'universe') ORDER BY updated_at DESC"
            ))?;
            let rows = stmt
                .query_map(params![project_id, ws], map_location)?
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
            conn.execute(
                "UPDATE locations SET
                    scope = ?1, name = ?2, type = ?3, summary = ?4, description = ?5,
                    visual_anchor_prompt = ?6, factions = ?7, rules = ?8,
                    first_appearance_node_id = ?9, updated_at = ?10
                 WHERE id = ?11",
                params![
                    text_of(&current, "scope", "project"),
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
            let next = if current.get("scope").and_then(|v| v.as_str()) == Some("universe") {
                "project"
            } else {
                "universe"
            };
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
        _workspace_id: Option<&str>,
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
            obj.insert("workspaceId".into(), json!(workspace_of(conn, project_id)?));
            obj.insert("scope".into(), json!("project"));
            insert_location(conn, &data)
        })
    }

    pub fn list_relationships(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, project_id, source_id, target_id, type, description, affinity
                 FROM relationships WHERE project_id = ?1",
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
                    }))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn list_axioms(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let ws = workspace_of(conn, project_id)?;
            let mut stmt = conn.prepare(&format!(
                "{AXIOM_SQL} WHERE project_id = ?1 OR (workspace_id = ?2 AND scope = 'universe')
                 ORDER BY sort_order ASC"
            ))?;
            let rows = stmt
                .query_map(params![project_id, ws], map_axiom)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_axiom(&self, data: Value) -> Result<Value> {
        self.with_conn(|conn| {
            let title = text_of(&data, "title", "").trim().to_string();
            if title.is_empty() {
                return Err(LibraryError::Message("法则标题不能为空".into()));
            }
            let id = Uuid::new_v4().to_string();
            let project_id = data.get("projectId").and_then(|v| v.as_str()).map(str::to_string);
            let workspace_id = if let Some(pid) = project_id.as_deref() {
                workspace_of(conn, pid)?
            } else if let Some(ws) = data.get("workspaceId").and_then(|v| v.as_str()) {
                ws.to_string()
            } else {
                "default".into()
            };
            let enabled = data.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
            conn.execute(
                "INSERT INTO axioms (id, project_id, workspace_id, scope, title, content, category, enabled, sort_order, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    id,
                    project_id,
                    workspace_id,
                    text_of(&data, "scope", "project"),
                    title,
                    text_of(&data, "content", ""),
                    text_of(&data, "category", "custom"),
                    if enabled { 1 } else { 0 },
                    data.get("sortOrder").and_then(|v| v.as_i64()).unwrap_or(0),
                    iso_now(),
                ],
            )?;
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            stmt.query_row([id], map_axiom).map_err(LibraryError::from)
        })
    }

    pub fn update_axiom(&self, data: Value) -> Result<Value> {
        let id = text_of(&data, "id", "");
        if id.is_empty() {
            return Err(LibraryError::Message("缺少法则 id".into()));
        }
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!("{AXIOM_SQL} WHERE id = ?1"))?;
            let mut current = stmt
                .query_row([&id], map_axiom)
                .optional()?
                .ok_or_else(|| LibraryError::Message("法则未找到".into()))?;
            if let (Some(dst), Some(src)) = (current.as_object_mut(), data.as_object()) {
                for (key, value) in src {
                    if key != "id" {
                        dst.insert(key.clone(), value.clone());
                    }
                }
            }
            let enabled = current.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
            conn.execute(
                "UPDATE axioms SET scope = ?1, title = ?2, content = ?3, category = ?4, enabled = ?5, sort_order = ?6 WHERE id = ?7",
                params![
                    text_of(&current, "scope", "project"),
                    text_of(&current, "title", ""),
                    text_of(&current, "content", ""),
                    text_of(&current, "category", "custom"),
                    if enabled { 1 } else { 0 },
                    current.get("sortOrder").and_then(|v| v.as_i64()).unwrap_or(0),
                    id,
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
                .ok_or_else(|| LibraryError::Message("法则未找到".into()))?;
            let next = if current.get("scope").and_then(|v| v.as_str()) == Some("universe") {
                "project"
            } else {
                "universe"
            };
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
                        resolution_notes, created_at, updated_at
                 FROM plot_hooks WHERE project_id = ?1 ORDER BY updated_at DESC",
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
                "INSERT INTO plot_hooks (
                    id, project_id, title, content, category, importance, status,
                    planted_node_id, expected_node_id, breadcrumbs, resolution_notes, created_at, updated_at
                 ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'planted', ?7, ?8, '[]', '', ?9, ?9)",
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
                "SELECT project_id FROM plot_hooks WHERE id = ?1",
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
                            "UPDATE plot_hooks SET {column} = ?1, updated_at = ?2 WHERE id = ?3"
                        ),
                        params![value.as_str(), iso_now(), id],
                    )?;
                }
            }

            if let Some(title) = data.get("title").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE plot_hooks SET title = ?1, updated_at = ?2 WHERE id = ?3",
                    params![title, iso_now(), id],
                )?;
            }
            if let Some(content) = data.get("content").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE plot_hooks SET content = ?1, updated_at = ?2 WHERE id = ?3",
                    params![content, iso_now(), id],
                )?;
            }
            if let Some(category) = data.get("category").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE plot_hooks SET category = ?1, updated_at = ?2 WHERE id = ?3",
                    params![category, iso_now(), id],
                )?;
            }
            if let Some(importance) = data.get("importance").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE plot_hooks SET importance = ?1, updated_at = ?2 WHERE id = ?3",
                    params![importance, iso_now(), id],
                )?;
            }
            if let Some(status) = data.get("status").and_then(|v| v.as_str()) {
                conn.execute(
                    "UPDATE plot_hooks SET status = ?1, updated_at = ?2 WHERE id = ?3",
                    params![status, iso_now(), id],
                )?;
            }
            if data.get("resolutionNotes").is_some() {
                conn.execute(
                    "UPDATE plot_hooks SET resolution_notes = ?1, updated_at = ?2 WHERE id = ?3",
                    params![text_of(&data, "resolutionNotes", ""), iso_now(), id],
                )?;
            }
            Ok(Success { success: true })
        })
    }

    pub fn delete_hook(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM plot_hooks WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    pub fn add_hook_breadcrumb(&self, id: &str, node_id: &str, note: &str) -> Result<Value> {
        self.transaction(|conn| {
            let project: String = conn.query_row("SELECT project_id FROM plot_hooks WHERE id = ?1", [id], |r| r.get(0))?;
            validate_node_link(conn, &project, Some(node_id))?;
            let raw: String = conn
                .query_row(
                    "SELECT breadcrumbs FROM plot_hooks WHERE id = ?1",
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
                "UPDATE plot_hooks SET breadcrumbs = ?1, status = CASE WHEN status = 'planted' THEN 'hinted' ELSE status END, updated_at = ?2 WHERE id = ?3",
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
            let project: String = conn.query_row("SELECT project_id FROM plot_hooks WHERE id = ?1", [id], |r| r.get(0))?;
            validate_node_link(conn, &project, Some(resolved_node_id))?;
            conn.execute(
                "UPDATE plot_hooks SET status = 'resolved', resolved_node_id = ?1, resolution_notes = COALESCE(?2, resolution_notes), updated_at = ?3 WHERE id = ?4",
                params![resolved_node_id, notes, iso_now(), id],
            )?;
            Ok(Success { success: true })
        })
    }

    pub fn list_foreshadowing(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            Ok(conn.prepare("SELECT f.id, f.node_id, f.description, f.type, f.linked_id, f.resolved, f.created_at FROM foreshadowing f JOIN outline_nodes n ON n.id = f.node_id WHERE f.project_id = ?1 AND n.deleted_at IS NULL ORDER BY f.created_at")?.query_map([project_id], |r| Ok(json!({"id": r.get::<_,String>(0)?,"nodeId":r.get::<_,String>(1)?,"description":r.get::<_,String>(2)?,"type":r.get::<_,String>(3)?,"linkedId":r.get::<_,Option<String>>(4)?,"resolved":r.get::<_,bool>(5)?,"createdAt":r.get::<_,String>(6)?})))?.collect::<std::result::Result<Vec<_>,_>>()?)
        })
    }

    pub fn accept_foreshadowing(&self, project_id: &str, proposal: &Value) -> Result<Value> {
        let description = text_of(proposal, "description", "").trim().to_string();
        let node_id = text_of(proposal, "nodeId", "");
        self.require_node(project_id, &node_id)?;
        let action = text_of(proposal, "action", "plant");
        if description.is_empty() || !["plant", "payoff"].contains(&action.as_str()) {
            return Err(LibraryError::Message("伏笔内容或操作无效".into()));
        }
        self.transaction(|conn| {
            let linked = proposal.get("linkedForeshadowId").and_then(Value::as_str);
            if action == "payoff" {
                let changed = conn.execute("UPDATE foreshadowing SET resolved = 1 WHERE id = ?1 AND project_id = ?2 AND type = 'plant' AND node_id IN (SELECT id FROM outline_nodes WHERE deleted_at IS NULL)", params![linked, project_id])?;
                if changed != 1 { return Err(LibraryError::Message("待回收的伏笔不属于当前作品".into())); }
            }
            let id = Uuid::new_v4().to_string();
            conn.execute("INSERT INTO foreshadowing (id, project_id, node_id, description, type, linked_id, resolved, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)", params![id, project_id, node_id, description, action, linked, action == "payoff", iso_now()])?;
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

fn workspace_for_data(conn: &Connection, data: &Value) -> Result<String> {
    match data.get("projectId").and_then(Value::as_str) {
        Some(project) => workspace_of(conn, project),
        None => Ok(text_of(data, "workspaceId", "default")),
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
    let ws = workspace_of(conn, project_id)?;
    let wanted = names(proposal);
    let mut stmt = conn.prepare(&format!(
        "{CHARACTER_SQL} WHERE project_id = ?1 OR (workspace_id = ?2 AND scope = 'universe')"
    ))?;
    for row in stmt.query_map(params![project_id, ws], map_character)? {
        let row = row?;
        if names(&row).iter().any(|name| wanted.contains(name)) {
            return Ok(Some(row));
        }
    }
    Ok(None)
}

fn find_location(conn: &Connection, project_id: &str, name: &str) -> Result<Option<Value>> {
    let ws = workspace_of(conn, project_id)?;
    let mut stmt = conn.prepare(&format!(
        "{LOCATION_SQL} WHERE project_id = ?1 OR (workspace_id = ?2 AND scope = 'universe')"
    ))?;
    for row in stmt.query_map(params![project_id, ws], map_location)? {
        let row = row?;
        if text_of(&row, "name", "").trim().to_lowercase() == name.trim().to_lowercase() {
            return Ok(Some(row));
        }
    }
    Ok(None)
}

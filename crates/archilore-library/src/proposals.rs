//! Proposals waiting for the author. Nothing here writes lore until the
//! author accepts; accepting dispatches by kind to the usual named function.

use crate::lore::parse_json;
use crate::{iso_now, Library, LibraryError, Result, Success};
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use uuid::Uuid;

pub const PROPOSAL_KINDS: &[&str] = &[
    "character",
    "location",
    "entry",
    "state",
    "relationship",
    "thread",
    "summary",
    "outline_change",
    "outline_delete",
];

fn map_proposal(r: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
        "id": r.get::<_, String>(0)?,
        "projectId": r.get::<_, String>(1)?,
        "kind": r.get::<_, String>(2)?,
        "payload": parse_json(r.get::<_, String>(3)?, json!({})),
        "sourceKind": r.get::<_, String>(4)?,
        "sourceId": r.get::<_, Option<String>>(5)?,
        "nodeId": r.get::<_, Option<String>>(6)?,
        "status": r.get::<_, String>(7)?,
        "createdAt": r.get::<_, String>(8)?,
        "updatedAt": r.get::<_, String>(9)?,
    }))
}

const PROPOSAL_SQL: &str = "SELECT id, project_id, kind, payload, source_kind, source_id, node_id, status, created_at, updated_at FROM proposals";

impl Library {
    pub fn create_proposal(
        &self,
        project_id: &str,
        kind: &str,
        payload: &Value,
        source_kind: &str,
        source_id: Option<&str>,
        node_id: Option<&str>,
    ) -> Result<Value> {
        if !PROPOSAL_KINDS.contains(&kind) {
            return Err(LibraryError::Message("提议类别无效".into()));
        }
        let source_kind = match source_kind {
            "distill" | "import" => source_kind,
            _ => "session",
        };
        let id = Uuid::new_v4().to_string();
        self.with_conn(|conn| {
            let now = iso_now();
            conn.execute(
                "INSERT INTO proposals (id, project_id, kind, payload, source_kind, source_id, node_id, status, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'pending', ?8, ?8)",
                params![id, project_id, kind, payload.to_string(), source_kind, source_id, node_id, now],
            )?;
            conn.query_row(&format!("{PROPOSAL_SQL} WHERE id = ?1"), [&id], map_proposal)
                .map_err(Into::into)
        })
    }

    pub fn list_proposals(&self, project_id: &str, status: Option<&str>) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{PROPOSAL_SQL} WHERE project_id = ?1 AND (?2 IS NULL OR status = ?2) ORDER BY created_at, id"
            ))?;
            let rows = stmt
                .query_map(params![project_id, status], map_proposal)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    fn proposal(&self, id: &str) -> Result<Value> {
        self.with_conn(|conn| {
            conn.query_row(&format!("{PROPOSAL_SQL} WHERE id = ?1"), [id], map_proposal)
                .optional()?
                .ok_or_else(|| LibraryError::Message("提议未找到".into()))
        })
    }

    fn settle(&self, id: &str, status: &str) -> Result<()> {
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE proposals SET status = ?1, updated_at = ?2 WHERE id = ?3",
                params![status, iso_now(), id],
            )?;
            Ok(())
        })
    }

    /// Accept a pending proposal, optionally with the author's edits.
    pub fn accept_proposal(&self, id: &str, edited: Option<&Value>) -> Result<Value> {
        let row = self.proposal(id)?;
        if row["status"] != "pending" {
            return Err(LibraryError::Message("这条提议已经处理过".into()));
        }
        let project = row["projectId"].as_str().unwrap_or("").to_string();
        let payload = edited.cloned().unwrap_or_else(|| row["payload"].clone());
        let result = match row["kind"].as_str().unwrap_or("") {
            "character" => self.accept_character_proposal(&project, &payload)?,
            "location" => self.accept_location_proposal(&project, &payload)?,
            "entry" => self.accept_entry_proposal(&project, &payload)?,
            "state" => {
                let mut data = payload.clone();
                data["source"] = json!("proposal");
                self.add_state(&project, &data)?
            }
            "relationship" => {
                let mut data = payload.clone();
                data["subjectKind"] = json!("relationship");
                data["source"] = json!("proposal");
                self.add_state(&project, &data)?
            }
            "thread" => match payload["action"].as_str() {
                Some("plant") | Some("payoff") => self.accept_foreshadowing(&project, &payload)?,
                _ => {
                    let mut data = payload.clone();
                    data["projectId"] = json!(project);
                    self.create_hook(data)?
                }
            },
            "summary" => {
                let node = payload["nodeId"].as_str().unwrap_or("");
                self.save_author_summary(
                    &project,
                    node,
                    payload["summary"].as_str().unwrap_or(""),
                )?;
                json!({"nodeId": node})
            }
            "outline_delete" => {
                self.accept_outline_deletion(&project, payload["nodeId"].as_str().unwrap_or(""))?
            }
            "outline_change" => self.apply_outline_change(&project, &payload)?,
            _ => return Err(LibraryError::Message("提议类别无效".into())),
        };
        self.settle(id, "accepted")?;
        Ok(json!({"success": true, "result": result}))
    }

    /// Drop pending proposals from an earlier run over the same source, e.g.
    /// when a chapter is finalized again.
    pub fn discard_pending_proposals(
        &self,
        project_id: &str,
        source_kind: &str,
        source_id: &str,
    ) -> Result<usize> {
        self.with_conn(|conn| {
            Ok(conn.execute(
                "DELETE FROM proposals WHERE project_id = ?1 AND source_kind = ?2 AND source_id = ?3 AND status = 'pending'",
                params![project_id, source_kind, source_id],
            )?)
        })
    }

    pub fn reject_proposal(&self, id: &str) -> Result<Success> {
        self.proposal(id)?;
        self.settle(id, "rejected")?;
        Ok(Success { success: true })
    }

    /// Apply an accepted outline change: `create`, `update` or `batch`.
    pub fn apply_outline_change(&self, project_id: &str, change: &Value) -> Result<Value> {
        use crate::OutlineNodeInput;
        let op = change["op"].as_str().unwrap_or("");
        let node_input = |item: &Value| -> Result<OutlineNodeInput> {
            let mut data = item.clone();
            data["projectId"] = json!(project_id);
            Ok(serde_json::from_value(data)?)
        };
        match op {
            "create" => {
                let mut input = node_input(&change["node"])?;
                input.id = None;
                if input.level.is_none() {
                    input.level = Some("chapter".into());
                }
                Ok(serde_json::to_value(self.create_outline_node(input)?)?)
            }
            "update" => {
                let id = change["nodeId"].as_str().unwrap_or("");
                self.require_node(project_id, id)?;
                let mut input = node_input(&change["node"])?;
                input.id = Some(id.to_string());
                Ok(serde_json::to_value(self.update_outline_node(input)?)?)
            }
            "batch" => {
                let chapters = change["chapters"]
                    .as_array()
                    .filter(|c| !c.is_empty() && c.len() <= 50)
                    .ok_or_else(|| LibraryError::Message("每次可创建 1 至 50 章".into()))?;
                let mut inputs = Vec::new();
                for chapter in chapters {
                    let mut data = chapter.clone();
                    data["parentId"] = change.get("parentId").cloned().unwrap_or(Value::Null);
                    data["level"] = json!("chapter");
                    let mut input = node_input(&data)?;
                    input.id = None;
                    inputs.push(input);
                }
                Ok(serde_json::to_value(self.create_outline_batch(inputs)?)?)
            }
            _ => Err(LibraryError::Message("大纲改动无效".into())),
        }
    }
}

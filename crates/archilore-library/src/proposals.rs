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
    "thread_touch",
    "summary",
    "premise",
    "beats",
    "beat_status",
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
        "groupId": r.get::<_, Option<String>>(7)?,
        "baseHash": r.get::<_, Option<String>>(8)?,
        "status": r.get::<_, String>(9)?,
        "createdAt": r.get::<_, String>(10)?,
        "updatedAt": r.get::<_, String>(11)?,
    }))
}

const PROPOSAL_SQL: &str = "SELECT id, project_id, kind, payload, source_kind, source_id, node_id, group_id, base_hash, status, created_at, updated_at FROM proposals";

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
        self.create_grouped_proposal(
            project_id,
            kind,
            payload,
            source_kind,
            source_id,
            node_id,
            None,
            None,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_grouped_proposal(
        &self,
        project_id: &str,
        kind: &str,
        payload: &Value,
        source_kind: &str,
        source_id: Option<&str>,
        node_id: Option<&str>,
        group_id: Option<&str>,
        base_hash: Option<&str>,
    ) -> Result<Value> {
        if !PROPOSAL_KINDS.contains(&kind) {
            return Err(LibraryError::Message("提议类别无效".into()));
        }
        let source_kind = match source_kind {
            "distill" | "import" | "expand" | "reconcile" => source_kind,
            _ => "session",
        };
        let id = Uuid::new_v4().to_string();
        self.with_conn(|conn| {
            let now = iso_now();
            conn.execute(
                "INSERT INTO proposals (id, project_id, kind, payload, source_kind, source_id, node_id, group_id, base_hash, status, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'pending', ?10, ?10)",
                params![
                    id,
                    project_id,
                    kind,
                    payload.to_string(),
                    source_kind,
                    source_id,
                    node_id,
                    group_id,
                    base_hash,
                    now
                ],
            )?;
            conn.query_row(&format!("{PROPOSAL_SQL} WHERE id = ?1"), [&id], map_proposal)
                .map_err(Into::into)
        })
    }

    pub fn list_proposals_by_group(&self, project_id: &str, group_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!(
                "{PROPOSAL_SQL} WHERE project_id = ?1 AND group_id = ?2 ORDER BY created_at, id"
            ))?;
            let rows = stmt
                .query_map(params![project_id, group_id], map_proposal)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    /// Check whether a proposal's `base_hash` no longer matches the current target content.
    pub fn proposal_is_stale(&self, proposal: &Value) -> Result<bool> {
        let Some(base) = proposal["baseHash"].as_str().filter(|s| !s.is_empty()) else {
            return Ok(false);
        };
        let project_id = proposal["projectId"].as_str().unwrap_or("");
        let kind = proposal["kind"].as_str().unwrap_or("");
        let current = match kind {
            "premise" => self
                .with_conn(|conn| crate::projects::get_project(conn, project_id))
                .map(|p| crate::plan::content_hash(&p.premise))
                .ok(),
            "outline_change" => {
                let node_id = proposal["payload"]["nodeId"]
                    .as_str()
                    .or_else(|| proposal["nodeId"].as_str());
                node_id
                    .and_then(|nid| self.require_node(project_id, nid).ok())
                    .map(|n| crate::plan::content_hash(&format!("{}\n{}\n{}", n.title, n.synopsis, n.ending)))
            }
            "beats" => {
                let node_id = proposal["payload"]["nodeId"]
                    .as_str()
                    .or_else(|| proposal["nodeId"].as_str());
                node_id
                    .and_then(|nid| self.list_beats(project_id, nid).ok())
                    .map(|beats| {
                        let joined = beats
                            .iter()
                            .map(|b| b.text.as_str())
                            .collect::<Vec<_>>()
                            .join("\n");
                        crate::plan::content_hash(&joined)
                    })
            }
            _ => None,
        };
        Ok(current.map(|h| h != base).unwrap_or(false))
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
            "thread_touch" => {
                let thread_id = payload["threadId"].as_str().unwrap_or("");
                let node_id = payload["nodeId"]
                    .as_str()
                    .or_else(|| row["nodeId"].as_str())
                    .unwrap_or("");
                let touch_kind = payload["kind"].as_str().unwrap_or("advance");
                let note = payload["note"].as_str().unwrap_or("");
                serde_json::to_value(self.record_thread_touch(
                    &project,
                    thread_id,
                    node_id,
                    touch_kind,
                    note,
                    "proposal",
                )?)?
            }
            "premise" => {
                let premise = payload["premise"].as_str().unwrap_or("");
                let origin = if edited.is_some() { "author" } else { "ai" };
                serde_json::to_value(self.set_premise(&project, premise, origin)?)?
            }
            "beats" => {
                let node_id = payload["nodeId"]
                    .as_str()
                    .or_else(|| row["nodeId"].as_str())
                    .unwrap_or("");
                let replace = payload["replace"].as_bool().unwrap_or(false);
                let origin = if edited.is_some() { "author" } else { "ai" };
                let items: Vec<(String, i64)> = payload["beats"]
                    .as_array()
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|item| {
                                if let Some(s) = item.as_str() {
                                    Some((s.to_string(), 0))
                                } else {
                                    item["text"].as_str().map(|t| {
                                        (t.to_string(), item["targetWords"].as_i64().unwrap_or(0))
                                    })
                                }
                            })
                            .collect()
                    })
                    .unwrap_or_default();
                serde_json::to_value(self.apply_beats(&project, node_id, &items, origin, replace)?)?
            }
            "beat_status" => {
                let beat_id = payload["beatId"].as_str().unwrap_or("");
                let status = payload["status"].as_str().unwrap_or("done");
                serde_json::to_value(self.update_beat(
                    &project,
                    beat_id,
                    crate::BeatInput {
                        status: Some(status.to_string()),
                        ..Default::default()
                    },
                )?)?
            }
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
            "outline_change" => {
                let mut data = payload.clone();
                if edited.is_none() {
                    if let Some(node) = data.get_mut("node").and_then(|v| v.as_object_mut()) {
                        if node.contains_key("synopsis") && !node.contains_key("synopsisOrigin") {
                            node.insert("synopsisOrigin".into(), json!("ai"));
                        }
                    }
                    if let Some(chapters) = data.get_mut("chapters").and_then(|v| v.as_array_mut()) {
                        for ch in chapters {
                            if let Some(obj) = ch.as_object_mut() {
                                if obj.contains_key("synopsis") && !obj.contains_key("synopsisOrigin") {
                                    obj.insert("synopsisOrigin".into(), json!("ai"));
                                }
                            }
                        }
                    }
                }
                self.apply_outline_change(&project, &data)?
            }
            _ => return Err(LibraryError::Message("提议类别无效".into())),
        };
        self.settle(id, "accepted")?;
        Ok(json!({"success": true, "result": result}))
    }

    pub fn accept_proposal_group(&self, project_id: &str, group_id: &str) -> Result<Value> {
        let rows = self.list_proposals_by_group(project_id, group_id)?;
        let mut accepted = Vec::new();
        for row in rows {
            if row["status"] == "pending" {
                let id = row["id"].as_str().unwrap_or("");
                accepted.push(self.accept_proposal(id, None)?);
            }
        }
        Ok(json!({"success": true, "count": accepted.len(), "results": accepted}))
    }

    pub fn reject_proposal_group(&self, project_id: &str, group_id: &str) -> Result<Value> {
        let rows = self.list_proposals_by_group(project_id, group_id)?;
        let mut count = 0usize;
        for row in rows {
            if row["status"] == "pending" {
                let id = row["id"].as_str().unwrap_or("");
                self.reject_proposal(id)?;
                count += 1;
            }
        }
        Ok(json!({"success": true, "count": count}))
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

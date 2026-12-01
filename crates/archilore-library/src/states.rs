//! Chapter-anchored state: from which chapter on an aspect of a character,
//! place, entry or relationship becomes what. "As of chapter N" follows the
//! outline's reading order, so moving a chapter re-times its states.

use crate::{iso_now, Library, LibraryError, Result, Success};
use rusqlite::params;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use uuid::Uuid;

const KINDS: &[&str] = &["character", "location", "entry", "relationship"];

/// subject id → aspect → value.
pub type StateMap = HashMap<String, BTreeMap<String, String>>;

impl Library {
    /// Record a state. The chapter must belong to the book.
    pub fn add_state(&self, project_id: &str, data: &Value) -> Result<Value> {
        let text = |key: &str| {
            data.get(key)
                .and_then(Value::as_str)
                .map(str::trim)
                .unwrap_or("")
                .to_string()
        };
        let (kind, subject, node, aspect, value) = (
            text("subjectKind"),
            text("subjectId"),
            text("nodeId"),
            text("aspect"),
            text("value"),
        );
        if !KINDS.contains(&kind.as_str()) || subject.is_empty() || aspect.is_empty() {
            return Err(LibraryError::Message("状态缺少对象或方面".into()));
        }
        self.require_node(project_id, &node)?;
        let source = if text("source") == "proposal" {
            "proposal"
        } else {
            "author"
        };
        let id = Uuid::new_v4().to_string();
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO lore_states (id, project_id, subject_kind, subject_id, node_id, aspect, value, source, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![id, project_id, kind, subject, node, aspect, value, source, iso_now()],
            )?;
            Ok(())
        })?;
        Ok(json!({"id": id}))
    }

    pub fn delete_state(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM lore_states WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    /// A subject's states in reading order, with the chapter title.
    pub fn list_states(
        &self,
        project_id: &str,
        subject_kind: &str,
        subject_id: &str,
    ) -> Result<Vec<Value>> {
        let position = self.positions(project_id)?;
        let mut rows = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT s.id, s.node_id, n.title, s.aspect, s.value, s.source, s.created_at
                 FROM lore_states s JOIN outline_nodes n ON n.id = s.node_id
                 WHERE s.project_id = ?1 AND s.subject_kind = ?2 AND s.subject_id = ?3 AND n.deleted_at IS NULL",
            )?;
            let rows = stmt
                .query_map(params![project_id, subject_kind, subject_id], |r| {
                    Ok(json!({
                        "id": r.get::<_, String>(0)?,
                        "nodeId": r.get::<_, String>(1)?,
                        "nodeTitle": r.get::<_, String>(2)?,
                        "aspect": r.get::<_, String>(3)?,
                        "value": r.get::<_, String>(4)?,
                        "source": r.get::<_, String>(5)?,
                        "createdAt": r.get::<_, String>(6)?,
                    }))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let key = |v: &Value| {
            (
                position
                    .get(v["nodeId"].as_str().unwrap_or(""))
                    .copied()
                    .unwrap_or(usize::MAX),
                v["createdAt"].as_str().unwrap_or("").to_string(),
            )
        };
        rows.sort_by_key(key);
        Ok(rows)
    }

    /// Each subject's latest value per aspect at chapter `as_of` (inclusive),
    /// or across the whole book when `as_of` is `None`.
    pub fn state_as_of(
        &self,
        project_id: &str,
        subject_kind: &str,
        as_of: Option<&str>,
    ) -> Result<StateMap> {
        let position = self.positions(project_id)?;
        let limit = match as_of {
            Some(id) => position.get(id).copied().unwrap_or(usize::MAX),
            None => usize::MAX,
        };
        let rows = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT subject_id, node_id, aspect, value, created_at FROM lore_states
                 WHERE project_id = ?1 AND subject_kind = ?2",
            )?;
            let rows = stmt
                .query_map(params![project_id, subject_kind], |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, String>(3)?,
                        r.get::<_, String>(4)?,
                    ))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let mut timed: Vec<_> = rows
            .into_iter()
            .filter_map(|(subject, node, aspect, value, created)| {
                let at = *position.get(&node)?;
                (at <= limit).then_some((at, created, subject, aspect, value))
            })
            .collect();
        timed.sort();
        let mut out: StateMap = HashMap::new();
        for (_, _, subject, aspect, value) in timed {
            out.entry(subject).or_default().insert(aspect, value);
        }
        Ok(out)
    }

    /// JSON view of `state_as_of` for UI lookup: `{ [subjectId]: { [aspect]: value } }`.
    pub fn state_as_of_json(
        &self,
        project_id: &str,
        subject_kind: &str,
        as_of: Option<&str>,
    ) -> Result<Value> {
        if !KINDS.contains(&subject_kind) {
            return Err(LibraryError::Message("未知的状态对象类型".into()));
        }
        let map = self.state_as_of(project_id, subject_kind, as_of)?;
        Ok(json!(map))
    }

    /// Reading position of every live node.
    pub(crate) fn positions(&self, project_id: &str) -> Result<HashMap<String, usize>> {
        Ok(self
            .reading_order(project_id)?
            .into_iter()
            .enumerate()
            .map(|(i, n)| (n.id, i))
            .collect())
    }
}

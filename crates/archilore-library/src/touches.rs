//! Thread touch log: records which chapters planted, advanced, hinted, resolved, or dropped a thread.

use crate::{Library, LibraryError, Result};
use archilore_blocks::iso_now;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const TOUCH_KINDS: &[&str] = &["plant", "advance", "hint", "resolve", "drop"];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThreadTouch {
    pub id: String,
    pub project_id: String,
    pub thread_id: String,
    pub node_id: String,
    pub kind: String,
    pub note: String,
    pub source: String,
    pub created_at: String,
}

impl Library {
    pub fn record_thread_touch(
        &self,
        project_id: &str,
        thread_id: &str,
        node_id: &str,
        kind: &str,
        note: &str,
        source: &str,
    ) -> Result<ThreadTouch> {
        if !TOUCH_KINDS.contains(&kind) {
            return Err(LibraryError::Message(format!("未知线索动作：{kind}")));
        }
        let source = if source == "proposal" {
            "proposal"
        } else {
            "author"
        };
        self.require_node(project_id, node_id)?;
        self.transaction(|conn| {
            let exists: bool = conn
                .query_row(
                    "SELECT 1 FROM threads WHERE id = ?1 AND project_id = ?2",
                    params![thread_id, project_id],
                    |_| Ok(true),
                )
                .unwrap_or(false);
            if !exists {
                return Err(LibraryError::Message("线索不属于当前作品".into()));
            }
            let id = Uuid::new_v4().to_string();
            let now = iso_now();
            conn.execute(
                "INSERT INTO thread_touches (id, project_id, thread_id, node_id, kind, note, source, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![id, project_id, thread_id, node_id, kind, note.trim(), source, now],
            )?;
            // Keep threads.status in sync for terminal touches.
            match kind {
                "resolve" => {
                    conn.execute(
                        "UPDATE threads SET status = 'resolved', resolved_node_id = ?1, updated_at = ?2 WHERE id = ?3",
                        params![node_id, now, thread_id],
                    )?;
                }
                "drop" => {
                    conn.execute(
                        "UPDATE threads SET status = 'abandoned', updated_at = ?1 WHERE id = ?2",
                        params![now, thread_id],
                    )?;
                }
                "advance" | "hint" => {
                    conn.execute(
                        "UPDATE threads SET status = 'active', updated_at = ?1 WHERE id = ?2 AND status = 'planted'",
                        params![now, thread_id],
                    )?;
                }
                _ => {}
            }
            Ok(ThreadTouch {
                id,
                project_id: project_id.to_string(),
                thread_id: thread_id.to_string(),
                node_id: node_id.to_string(),
                kind: kind.to_string(),
                note: note.trim().to_string(),
                source: source.to_string(),
                created_at: now,
            })
        })
    }

    pub fn list_thread_touches(
        &self,
        project_id: &str,
        thread_id: Option<&str>,
    ) -> Result<Vec<ThreadTouch>> {
        self.with_conn(|conn| {
            if let Some(tid) = thread_id {
                let mut stmt = conn.prepare(
                    "SELECT id, project_id, thread_id, node_id, kind, note, source, created_at
                     FROM thread_touches WHERE project_id = ?1 AND thread_id = ?2
                     ORDER BY created_at ASC",
                )?;
                let rows = stmt
                    .query_map(params![project_id, tid], map_touch)?
                    .collect::<std::result::Result<Vec<_>, _>>()?;
                Ok(rows)
            } else {
                let mut stmt = conn.prepare(
                    "SELECT id, project_id, thread_id, node_id, kind, note, source, created_at
                     FROM thread_touches WHERE project_id = ?1
                     ORDER BY created_at ASC",
                )?;
                let rows = stmt
                    .query_map([project_id], map_touch)?
                    .collect::<std::result::Result<Vec<_>, _>>()?;
                Ok(rows)
            }
        })
    }
}

fn map_touch(row: &rusqlite::Row<'_>) -> rusqlite::Result<ThreadTouch> {
    Ok(ThreadTouch {
        id: row.get(0)?,
        project_id: row.get(1)?,
        thread_id: row.get(2)?,
        node_id: row.get(3)?,
        kind: row.get(4)?,
        note: row.get(5)?,
        source: row.get(6)?,
        created_at: row.get(7)?,
    })
}

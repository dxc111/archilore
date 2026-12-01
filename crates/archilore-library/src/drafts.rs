//! Draft registration for AI-inserted prose blocks (Invariant 7).
//!
//! When AI inserts paragraphs into a chapter, each block is registered as `draft`.
//! Once the author edits it, its state flips to `edited`; confirming removes the draft badge;
//! discarding removes the registration (and the caller deletes the block from the chapter).

use crate::{Library, LibraryError, Result};
use archilore_blocks::iso_now;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DraftMark {
    pub id: String,
    pub project_id: String,
    pub node_id: String,
    pub beat_id: Option<String>,
    pub block_id: String,
    pub state: String,
    pub created_at: String,
    pub updated_at: String,
}

impl Library {
    pub fn list_drafts(&self, project_id: &str, node_id: &str) -> Result<Vec<DraftMark>> {
        self.require_node(project_id, node_id)?;
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, project_id, node_id, beat_id, block_id, state, created_at, updated_at
                 FROM drafts WHERE project_id = ?1 AND node_id = ?2
                 ORDER BY created_at ASC",
            )?;
            let rows = stmt
                .query_map(params![project_id, node_id], map_draft)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn register_drafts(
        &self,
        project_id: &str,
        node_id: &str,
        beat_id: Option<&str>,
        block_ids: &[String],
    ) -> Result<Vec<DraftMark>> {
        self.require_node(project_id, node_id)?;
        self.transaction(|conn| {
            let now = iso_now();
            let mut out = Vec::with_capacity(block_ids.len());
            for block_id in block_ids {
                let id = Uuid::new_v4().to_string();
                conn.execute(
                    "INSERT INTO drafts (id, project_id, node_id, beat_id, block_id, state, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, 'draft', ?6, ?6)",
                    params![id, project_id, node_id, beat_id, block_id, now],
                )?;
                out.push(get_draft(conn, &id)?);
            }
            if let Some(bid) = beat_id {
                conn.execute(
                    "UPDATE beats SET status = 'drafted', updated_at = ?1
                     WHERE id = ?2 AND project_id = ?3 AND status = 'todo'",
                    params![now, bid, project_id],
                )?;
            }
            Ok(out)
        })
    }

    pub fn set_draft_state(
        &self,
        project_id: &str,
        draft_id: &str,
        state: &str,
    ) -> Result<DraftMark> {
        let state = match state {
            "draft" | "edited" | "confirmed" => state,
            _ => return Err(LibraryError::Message(format!("无效草稿状态：{state}"))),
        };
        self.with_conn(|conn| {
            let now = iso_now();
            let changed = conn.execute(
                "UPDATE drafts SET state = ?1, updated_at = ?2 WHERE id = ?3 AND project_id = ?4",
                params![state, now, draft_id, project_id],
            )?;
            if changed == 0 {
                return Err(LibraryError::Message(format!("draft not found: {draft_id}")));
            }
            get_draft(conn, draft_id)
        })
    }

    pub fn mark_blocks_edited(
        &self,
        project_id: &str,
        node_id: &str,
        block_ids: &[String],
    ) -> Result<usize> {
        if block_ids.is_empty() {
            return Ok(0);
        }
        self.transaction(|conn| {
            let now = iso_now();
            let mut count = 0;
            for block_id in block_ids {
                count += conn.execute(
                    "UPDATE drafts SET state = 'edited', updated_at = ?1
                     WHERE project_id = ?2 AND node_id = ?3 AND block_id = ?4 AND state = 'draft'",
                    params![now, project_id, node_id, block_id],
                )?;
            }
            Ok(count)
        })
    }

    pub fn confirm_all_drafts(&self, project_id: &str, node_id: &str) -> Result<usize> {
        self.require_node(project_id, node_id)?;
        self.with_conn(|conn| {
            let now = iso_now();
            let count = conn.execute(
                "UPDATE drafts SET state = 'confirmed', updated_at = ?1
                 WHERE project_id = ?2 AND node_id = ?3 AND state != 'confirmed'",
                params![now, project_id, node_id],
            )?;
            Ok(count)
        })
    }

    pub fn delete_draft(&self, project_id: &str, draft_id: &str) -> Result<bool> {
        self.with_conn(|conn| {
            let count = conn.execute(
                "DELETE FROM drafts WHERE id = ?1 AND project_id = ?2",
                params![draft_id, project_id],
            )?;
            Ok(count > 0)
        })
    }
}

fn get_draft(conn: &rusqlite::Connection, id: &str) -> Result<DraftMark> {
    conn.query_row(
        "SELECT id, project_id, node_id, beat_id, block_id, state, created_at, updated_at
         FROM drafts WHERE id = ?1",
        [id],
        map_draft,
    )
    .optional()?
    .ok_or_else(|| LibraryError::Message(format!("draft not found: {id}")))
}

fn map_draft(row: &rusqlite::Row<'_>) -> rusqlite::Result<DraftMark> {
    Ok(DraftMark {
        id: row.get(0)?,
        project_id: row.get(1)?,
        node_id: row.get(2)?,
        beat_id: row.get(3)?,
        block_id: row.get(4)?,
        state: row.get(5)?,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

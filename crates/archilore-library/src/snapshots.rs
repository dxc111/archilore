//! Chapter-level lightweight snapshots: auto-saved before finalizing, full
//! rewrites, bulk replacements, or restores, plus manual snapshots by the author.

use crate::{iso_now, Library, LibraryError, Result, Success};
use archilore_blocks::{count_words, ContentBlock};
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use uuid::Uuid;

const REASONS: &[&str] = &["manual", "finalize", "rewrite", "replace", "restore"];
const MAX_AUTO_SNAPSHOTS: i64 = 30;

fn hash_str(input: &str) -> String {
    format!("{:x}", Sha256::digest(input.as_bytes()))[..16].to_string()
}

fn blocks_prose(blocks: &[ContentBlock]) -> String {
    blocks
        .iter()
        .filter(|b| b.block_type != "note")
        .map(|b| crate::prose_text(&b.content))
        .filter(|text| !text.is_empty())
        .collect::<Vec<_>>()
        .join("\n\n")
}

fn preview_of(prose: &str) -> String {
    let trimmed = prose.trim();
    let preview: String = trimmed.chars().take(120).collect();
    if trimmed.chars().count() > 120 {
        format!("{preview}…")
    } else {
        preview
    }
}

impl Library {
    /// Save a snapshot of the chapter's current blocks. Skips creating a duplicate
    /// when the latest snapshot has the exact same prose hash (unless the author
    /// explicitly gave a custom label for a manual snapshot).
    pub fn create_snapshot(
        &self,
        project_id: &str,
        node_id: &str,
        reason: &str,
        label: &str,
    ) -> Result<Value> {
        self.require_node(project_id, node_id)?;
        let reason = if REASONS.contains(&reason) {
            reason
        } else {
            "manual"
        };
        let label = label.trim().to_string();
        let blocks = self.load_blocks(project_id, node_id)?;
        let prose = blocks_prose(&blocks);
        let word_count = count_words(&prose);
        let blocks_json = serde_json::to_string(&blocks)?;
        let prose_hash = hash_str(&blocks_json);

        let latest: Option<(String, String, String, String, i64, String)> =
            self.with_conn(|conn| {
                conn.query_row(
                    "SELECT id, label, reason, prose_hash, word_count, created_at
                     FROM chapter_snapshots
                     WHERE project_id = ?1 AND node_id = ?2
                     ORDER BY created_at DESC, rowid DESC
                     LIMIT 1",
                    params![project_id, node_id],
                    |r| {
                        Ok((
                            r.get(0)?,
                            r.get(1)?,
                            r.get(2)?,
                            r.get(3)?,
                            r.get(4)?,
                            r.get(5)?,
                        ))
                    },
                )
                .optional()
                .map_err(Into::into)
            })?;

        if let Some((existing_id, existing_label, existing_reason, existing_hash, existing_words, existing_at)) = latest {
            if existing_hash == prose_hash && (reason != "manual" || label.is_empty() || label == existing_label) {
                return Ok(json!({
                    "id": existing_id,
                    "nodeId": node_id,
                    "label": existing_label,
                    "reason": existing_reason,
                    "wordCount": existing_words,
                    "proseHash": existing_hash,
                    "createdAt": existing_at,
                    "preview": preview_of(&prose),
                    "deduplicated": true,
                }));
            }
        }

        let id = Uuid::new_v4().to_string();
        let now = iso_now();
        self.transaction(|conn| {
            conn.execute(
                "INSERT INTO chapter_snapshots (id, project_id, node_id, label, reason, word_count, prose_hash, blocks_json, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![id, project_id, node_id, label, reason, word_count, prose_hash, blocks_json, now],
            )?;
            if reason != "manual" {
                conn.execute(
                    "DELETE FROM chapter_snapshots
                     WHERE id IN (
                       SELECT id FROM chapter_snapshots
                       WHERE project_id = ?1 AND node_id = ?2 AND reason != 'manual'
                       ORDER BY created_at DESC, rowid DESC
                       LIMIT -1 OFFSET ?3
                     )",
                    params![project_id, node_id, MAX_AUTO_SNAPSHOTS],
                )?;
            }
            Ok(())
        })?;

        Ok(json!({
            "id": id,
            "nodeId": node_id,
            "label": label,
            "reason": reason,
            "wordCount": word_count,
            "proseHash": prose_hash,
            "createdAt": now,
            "preview": preview_of(&prose),
            "deduplicated": false,
        }))
    }

    pub fn list_snapshots(&self, project_id: &str, node_id: &str) -> Result<Vec<Value>> {
        self.require_node(project_id, node_id)?;
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, node_id, label, reason, word_count, prose_hash, blocks_json, created_at
                 FROM chapter_snapshots
                 WHERE project_id = ?1 AND node_id = ?2
                 ORDER BY created_at DESC, rowid DESC",
            )?;
            let rows = stmt
                .query_map(params![project_id, node_id], |r| {
                    let blocks_raw: String = r.get(6)?;
                    let blocks: Vec<ContentBlock> =
                        serde_json::from_str(&blocks_raw).unwrap_or_default();
                    let prose = blocks_prose(&blocks);
                    Ok(json!({
                        "id": r.get::<_, String>(0)?,
                        "nodeId": r.get::<_, String>(1)?,
                        "label": r.get::<_, String>(2)?,
                        "reason": r.get::<_, String>(3)?,
                        "wordCount": r.get::<_, i64>(4)?,
                        "proseHash": r.get::<_, String>(5)?,
                        "createdAt": r.get::<_, String>(7)?,
                        "preview": preview_of(&prose),
                    }))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn get_snapshot(&self, project_id: &str, snapshot_id: &str) -> Result<Value> {
        self.with_conn(|conn| {
            let row = conn
                .query_row(
                    "SELECT id, node_id, label, reason, word_count, prose_hash, blocks_json, created_at
                     FROM chapter_snapshots
                     WHERE id = ?1 AND project_id = ?2",
                    params![snapshot_id, project_id],
                    |r| {
                        Ok((
                            r.get::<_, String>(0)?,
                            r.get::<_, String>(1)?,
                            r.get::<_, String>(2)?,
                            r.get::<_, String>(3)?,
                            r.get::<_, i64>(4)?,
                            r.get::<_, String>(5)?,
                            r.get::<_, String>(6)?,
                            r.get::<_, String>(7)?,
                        ))
                    },
                )
                .optional()?
                .ok_or_else(|| LibraryError::Message("未找到该历史快照".into()))?;
            let blocks: Vec<ContentBlock> = serde_json::from_str(&row.6)?;
            let prose = blocks_prose(&blocks);
            Ok(json!({
                "id": row.0,
                "nodeId": row.1,
                "label": row.2,
                "reason": row.3,
                "wordCount": row.4,
                "proseHash": row.5,
                "createdAt": row.7,
                "prose": prose,
                "blocks": blocks,
            }))
        })
    }

    /// Restore a chapter to a previous snapshot. Always takes a safety snapshot
    /// of the current chapter first so nothing can be lost.
    pub fn restore_snapshot(
        &self,
        project_id: &str,
        node_id: &str,
        snapshot_id: &str,
    ) -> Result<Value> {
        self.require_node(project_id, node_id)?;
        let (target_node_id, blocks_raw): (String, String) = self.with_conn(|conn| {
            conn.query_row(
                "SELECT node_id, blocks_json FROM chapter_snapshots WHERE id = ?1 AND project_id = ?2",
                params![snapshot_id, project_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| LibraryError::Message("未找到该历史快照".into()))
        })?;
        if target_node_id != node_id {
            return Err(LibraryError::Message("该快照不属于当前章节".into()));
        }
        let target_blocks: Vec<ContentBlock> = serde_json::from_str(&blocks_raw)?;
        let _ = self.create_snapshot(project_id, node_id, "restore", "恢复前自动备份")?;
        let saved = self.save_blocks(project_id, node_id, target_blocks)?;
        Ok(json!({
            "success": saved.success,
            "totalWordCount": saved.total_word_count,
            "restoredSnapshotId": snapshot_id,
        }))
    }

    pub fn delete_snapshot(&self, id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM chapter_snapshots WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }
}

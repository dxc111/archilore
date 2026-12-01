//! Reader-perspective preview reports (`chapter_reads`).

use crate::{Library, Result};
use archilore_blocks::iso_now;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChapterRead {
    pub id: String,
    pub project_id: String,
    pub node_id: String,
    pub prose_hash: String,
    pub report: Value,
    pub created_at: String,
}

impl Library {
    pub fn save_chapter_read(
        &self,
        project_id: &str,
        node_id: &str,
        prose_hash: &str,
        report: &Value,
    ) -> Result<ChapterRead> {
        self.require_node(project_id, node_id)?;
        let id = Uuid::new_v4().to_string();
        let now = iso_now();
        let raw = serde_json::to_string(report)?;
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO chapter_reads (id, project_id, node_id, prose_hash, report, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, project_id, node_id, prose_hash, raw, now],
            )?;
            Ok(ChapterRead {
                id,
                project_id: project_id.to_string(),
                node_id: node_id.to_string(),
                prose_hash: prose_hash.to_string(),
                report: report.clone(),
                created_at: now,
            })
        })
    }

    pub fn latest_chapter_read(
        &self,
        project_id: &str,
        node_id: &str,
    ) -> Result<Option<ChapterRead>> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT id, project_id, node_id, prose_hash, report, created_at
                 FROM chapter_reads WHERE project_id = ?1 AND node_id = ?2
                 ORDER BY created_at DESC LIMIT 1",
                params![project_id, node_id],
                map_read,
            )
            .optional()
            .map_err(Into::into)
        })
    }

    pub fn list_chapter_reads(&self, project_id: &str, node_id: &str) -> Result<Vec<ChapterRead>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, project_id, node_id, prose_hash, report, created_at
                 FROM chapter_reads WHERE project_id = ?1 AND node_id = ?2
                 ORDER BY created_at DESC",
            )?;
            let rows = stmt
                .query_map(params![project_id, node_id], map_read)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }
}

fn map_read(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChapterRead> {
    let raw: String = row.get(4)?;
    Ok(ChapterRead {
        id: row.get(0)?,
        project_id: row.get(1)?,
        node_id: row.get(2)?,
        prose_hash: row.get(3)?,
        report: serde_json::from_str(&raw).unwrap_or_else(|_| Value::String(raw)),
        created_at: row.get(5)?,
    })
}

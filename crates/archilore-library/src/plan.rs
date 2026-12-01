//! Four-layer plan model: book premise, volume synopsis, chapter synopsis, and chapter beats.
//!
//! Enforces Invariant 2: any author edit flips `origin` to `'author'`; AI proposals set `'ai'`.

use crate::{Library, LibraryError, OutlineNode, Project, Result};
use archilore_blocks::iso_now;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

pub const BEAT_STATUSES: &[&str] = &["todo", "drafted", "done", "dropped"];

pub fn normalize_origin(origin: Option<&str>) -> &'static str {
    match origin.map(str::trim) {
        Some("ai") => "ai",
        _ => "author",
    }
}

pub fn normalize_beat_status(status: Option<&str>) -> &'static str {
    match status.map(str::trim) {
        Some("drafted") => "drafted",
        Some("done") => "done",
        Some("dropped") => "dropped",
        _ => "todo",
    }
}

/// Short hex SHA-256 fingerprint for `proposals.base_hash` staleness checks.
pub fn content_hash(text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(16);
    for byte in &digest[..8] {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    hex
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Beat {
    pub id: String,
    pub project_id: String,
    pub node_id: String,
    pub ord: i64,
    pub text: String,
    pub origin: String,
    pub status: String,
    pub target_words: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct BeatInput {
    pub id: Option<String>,
    pub text: Option<String>,
    pub origin: Option<String>,
    pub status: Option<String>,
    pub target_words: Option<i64>,
    pub ord: Option<i64>,
}

/// The vertical plan chain above and inside a chapter, used by context assembly and `expand`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanChain {
    pub project_id: String,
    pub book_name: String,
    pub premise: String,
    pub premise_origin: String,
    pub volume: Option<OutlineNode>,
    pub chapter: Option<OutlineNode>,
    pub next_chapter: Option<OutlineNode>,
    pub beats: Vec<Beat>,
}

impl Library {
    pub fn set_premise(&self, project_id: &str, premise: &str, origin: &str) -> Result<Project> {
        let origin = normalize_origin(Some(origin));
        self.with_conn(|conn| {
            let now = iso_now();
            let updated = conn.execute(
                "UPDATE projects SET premise = ?1, premise_origin = ?2, updated_at = ?3 WHERE id = ?4",
                params![premise, origin, now, project_id],
            )?;
            if updated == 0 {
                return Err(LibraryError::Message(format!("project not found: {project_id}")));
            }
            crate::projects::get_project(conn, project_id)
        })
    }

    pub fn list_beats(&self, project_id: &str, node_id: &str) -> Result<Vec<Beat>> {
        self.require_node(project_id, node_id)?;
        self.with_conn(|conn| load_beats(conn, node_id))
    }

    pub fn list_project_beats(&self, project_id: &str) -> Result<Vec<Beat>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT b.id, b.project_id, b.node_id, b.ord, b.text, b.origin, b.status, b.target_words, b.created_at, b.updated_at
                 FROM beats b
                 JOIN outline_nodes n ON n.id = b.node_id
                 WHERE b.project_id = ?1 AND n.deleted_at IS NULL
                 ORDER BY b.node_id, b.ord ASC, b.created_at ASC",
            )?;
            let rows = stmt
                .query_map([project_id], map_beat)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_beat(&self, project_id: &str, node_id: &str, input: BeatInput) -> Result<Beat> {
        self.require_node(project_id, node_id)?;
        let text = input.text.unwrap_or_default().trim().to_string();
        if text.is_empty() {
            return Err(LibraryError::Message("节拍内容不能为空".into()));
        }
        let origin = normalize_origin(input.origin.as_deref());
        let status = normalize_beat_status(input.status.as_deref());
        let target_words = input.target_words.unwrap_or(0).max(0);
        let id = input.id.unwrap_or_else(|| Uuid::new_v4().to_string());
        self.with_conn(|conn| {
            let ord = match input.ord {
                Some(o) => o,
                None => {
                    let max: i64 = conn.query_row(
                        "SELECT COALESCE(MAX(ord), -1) FROM beats WHERE node_id = ?1",
                        [node_id],
                        |r| r.get(0),
                    )?;
                    max + 1
                }
            };
            let now = iso_now();
            conn.execute(
                "INSERT INTO beats (id, project_id, node_id, ord, text, origin, status, target_words, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)",
                params![id, project_id, node_id, ord, text, origin, status, target_words, now],
            )?;
            get_beat(conn, &id)
        })
    }

    pub fn update_beat(&self, project_id: &str, beat_id: &str, input: BeatInput) -> Result<Beat> {
        self.with_conn(|conn| {
            let existing = get_beat(conn, beat_id)?;
            if existing.project_id != project_id {
                return Err(LibraryError::Message("节拍不属于当前作品".into()));
            }
            let now = iso_now();
            if let Some(text) = &input.text {
                let text = text.trim();
                if text.is_empty() {
                    return Err(LibraryError::Message("节拍内容不能为空".into()));
                }
                let origin = normalize_origin(input.origin.as_deref());
                conn.execute(
                    "UPDATE beats SET text = ?1, origin = ?2, updated_at = ?3 WHERE id = ?4",
                    params![text, origin, now, beat_id],
                )?;
            } else if let Some(origin) = &input.origin {
                let origin = normalize_origin(Some(origin));
                conn.execute(
                    "UPDATE beats SET origin = ?1, updated_at = ?2 WHERE id = ?3",
                    params![origin, now, beat_id],
                )?;
            }
            if let Some(status) = &input.status {
                let status = normalize_beat_status(Some(status));
                conn.execute(
                    "UPDATE beats SET status = ?1, updated_at = ?2 WHERE id = ?3",
                    params![status, now, beat_id],
                )?;
            }
            if let Some(words) = input.target_words {
                conn.execute(
                    "UPDATE beats SET target_words = ?1, updated_at = ?2 WHERE id = ?3",
                    params![words.max(0), now, beat_id],
                )?;
            }
            if let Some(ord) = input.ord {
                conn.execute(
                    "UPDATE beats SET ord = ?1, updated_at = ?2 WHERE id = ?3",
                    params![ord, now, beat_id],
                )?;
            }
            get_beat(conn, beat_id)
        })
    }

    pub fn delete_beat(&self, project_id: &str, beat_id: &str) -> Result<bool> {
        self.with_conn(|conn| {
            let deleted = conn.execute(
                "DELETE FROM beats WHERE id = ?1 AND project_id = ?2",
                params![beat_id, project_id],
            )?;
            Ok(deleted > 0)
        })
    }

    pub fn reorder_beats(
        &self,
        project_id: &str,
        node_id: &str,
        beat_ids: &[String],
    ) -> Result<Vec<Beat>> {
        self.require_node(project_id, node_id)?;
        self.transaction(|conn| {
            let now = iso_now();
            for (idx, id) in beat_ids.iter().enumerate() {
                conn.execute(
                    "UPDATE beats SET ord = ?1, updated_at = ?2 WHERE id = ?3 AND project_id = ?4 AND node_id = ?5",
                    params![idx as i64, now, id, project_id, node_id],
                )?;
            }
            load_beats(conn, node_id)
        })
    }

    /// Replace or append beats for a chapter (used when accepting a `beats` proposal).
    /// When `preserve_author` is true, existing `'author'` beats are kept at the top and new beats follow.
    pub fn apply_beats(
        &self,
        project_id: &str,
        node_id: &str,
        items: &[(String, i64)],
        origin: &str,
        replace_existing: bool,
    ) -> Result<Vec<Beat>> {
        self.require_node(project_id, node_id)?;
        let origin = normalize_origin(Some(origin));
        self.transaction(|conn| {
            let now = iso_now();
            if replace_existing {
                conn.execute(
                    "DELETE FROM beats WHERE project_id = ?1 AND node_id = ?2",
                    params![project_id, node_id],
                )?;
            }
            let start_ord: i64 = conn.query_row(
                "SELECT COALESCE(MAX(ord), -1) + 1 FROM beats WHERE node_id = ?1",
                [node_id],
                |r| r.get(0),
            )?;
            for (offset, (text, target_words)) in items.iter().enumerate() {
                let text = text.trim();
                if text.is_empty() {
                    continue;
                }
                let id = Uuid::new_v4().to_string();
                conn.execute(
                    "INSERT INTO beats (id, project_id, node_id, ord, text, origin, status, target_words, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'todo', ?7, ?8, ?8)",
                    params![
                        id,
                        project_id,
                        node_id,
                        start_ord + offset as i64,
                        text,
                        origin,
                        (*target_words).max(0),
                        now
                    ],
                )?;
            }
            load_beats(conn, node_id)
        })
    }

    /// Build the vertical plan chain (book premise -> volume -> chapter -> next chapter + beats).
    pub fn plan_chain(&self, project_id: &str, node_id: Option<&str>) -> Result<PlanChain> {
        let project = self.with_conn(|conn| crate::projects::get_project(conn, project_id))?;
        let outline = self.load_outline(project_id)?;
        let Some(node_id) = node_id else {
            return Ok(PlanChain {
                project_id: project.id,
                book_name: project.name,
                premise: project.premise,
                premise_origin: project.premise_origin,
                volume: None,
                chapter: None,
                next_chapter: None,
                beats: Vec::new(),
            });
        };

        let mut flat: Vec<&OutlineNode> = Vec::new();
        fn walk<'a>(nodes: &'a [OutlineNode], out: &mut Vec<&'a OutlineNode>) {
            for n in nodes {
                out.push(n);
                walk(&n.children, out);
            }
        }
        walk(&outline.roots, &mut flat);

        let pos = flat.iter().position(|n| n.id == node_id);
        let target = pos.map(|i| flat[i].clone());
        let volume = target.as_ref().and_then(|node| {
            if node.level == "volume" {
                Some(node.clone())
            } else {
                node.parent_id
                    .as_deref()
                    .and_then(|pid| flat.iter().find(|n| n.id == pid).map(|n| (*n).clone()))
            }
        });
        let chapter = target.as_ref().and_then(|node| {
            if node.level == "volume" {
                None
            } else {
                Some(node.clone())
            }
        });
        let next_chapter = pos.and_then(|i| {
            flat[i + 1..]
                .iter()
                .find(|n| n.level != "volume")
                .map(|n| (*n).clone())
        });
        let beats = match &chapter {
            Some(ch) => self.with_conn(|conn| load_beats(conn, &ch.id))?,
            None => Vec::new(),
        };

        Ok(PlanChain {
            project_id: project.id,
            book_name: project.name,
            premise: project.premise,
            premise_origin: project.premise_origin,
            volume,
            chapter,
            next_chapter,
            beats,
        })
    }
}

pub(crate) fn load_beats(conn: &rusqlite::Connection, node_id: &str) -> Result<Vec<Beat>> {
    let mut stmt = conn.prepare(
        "SELECT id, project_id, node_id, ord, text, origin, status, target_words, created_at, updated_at
         FROM beats WHERE node_id = ?1 ORDER BY ord ASC, created_at ASC",
    )?;
    let rows = stmt
        .query_map([node_id], map_beat)?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    Ok(rows)
}

fn get_beat(conn: &rusqlite::Connection, id: &str) -> Result<Beat> {
    conn.query_row(
        "SELECT id, project_id, node_id, ord, text, origin, status, target_words, created_at, updated_at
         FROM beats WHERE id = ?1",
        [id],
        map_beat,
    )
    .optional()?
    .ok_or_else(|| LibraryError::Message(format!("beat not found: {id}")))
}

fn map_beat(row: &rusqlite::Row<'_>) -> rusqlite::Result<Beat> {
    Ok(Beat {
        id: row.get(0)?,
        project_id: row.get(1)?,
        node_id: row.get(2)?,
        ord: row.get(3)?,
        text: row.get(4)?,
        origin: row.get(5)?,
        status: row.get(6)?,
        target_words: row.get(7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

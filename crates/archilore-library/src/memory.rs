use crate::{Library, LibraryError, Result};
use archilore_blocks::iso_now;
use rusqlite::{params, OptionalExtension};
use serde_json::{json, Value};

impl Library {
    /// Every live node's summary, chapters and volumes alike.
    pub fn rolling_summaries(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            Ok(conn.prepare("SELECT s.node_id, s.node_title, s.summary, s.key_events, s.character_state_changes, s.relationship_changes, s.brief, s.source, s.stale, s.level, s.child_hash, s.source_hash FROM rolling_summaries s JOIN outline_nodes n ON n.id = s.node_id WHERE s.project_id = ?1 AND n.deleted_at IS NULL ORDER BY n.sort_order")?
                .query_map([project_id], |r| Ok(json!({"nodeId":r.get::<_,String>(0)?,"nodeTitle":r.get::<_,String>(1)?,"summary":r.get::<_,String>(2)?,"keyEvents":r.get::<_,String>(3)?,"characterStateChanges":r.get::<_,String>(4)?,"relationshipChanges":r.get::<_,String>(5)?,"brief":r.get::<_,String>(6)?,"source":r.get::<_,String>(7)?,"stale":r.get::<_,bool>(8)?,"level":r.get::<_,String>(9)?,"childHash":r.get::<_,String>(10)?,"sourceHash":r.get::<_,String>(11)?})))?
                .collect::<std::result::Result<Vec<_>,_>>()?)
        })
    }

    /// The author's own summary for a chapter or volume. It is never
    /// overwritten by a generated one, only marked stale.
    pub fn save_author_summary(&self, project_id: &str, node_id: &str, summary: &str) -> Result<()> {
        let node = self.require_node(project_id, node_id)?;
        let summary = summary.trim();
        if summary.is_empty() {
            return Err(LibraryError::Message("摘要不能为空".into()));
        }
        self.transaction(|conn| {
            let now = iso_now();
            conn.execute("INSERT INTO rolling_summaries (node_id, project_id, node_title, level, summary, brief, source, stale, generated_at, source_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'author', 0, ?7, '') ON CONFLICT(node_id) DO UPDATE SET summary = excluded.summary, brief = excluded.brief, source = 'author', stale = 0, node_title = excluded.node_title, generated_at = excluded.generated_at", params![node.id, node.project_id, node.title, node.level, summary, brief_of(summary), now])?;
            conn.execute("UPDATE outline_nodes SET ai_summary = ?1, summary_updated_at = ?2 WHERE id = ?3", params![summary, now, node.id])?;
            mark_parent_stale(conn, &node)?;
            Ok(())
        })
    }

    /// A volume's rolled-up summary, generated from its chapters' summaries.
    pub fn save_volume_digest(&self, project_id: &str, volume_id: &str, digest: &Value, child_hash: &str) -> Result<()> {
        let node = self.require_node(project_id, volume_id)?;
        self.transaction(|conn| write_chapter_digest(conn, &node, digest, child_hash, child_hash))
    }

    /// Save the session memo. It describes the discussion, not the prose, so it
    /// never touches the chapter digests that later chapters read as 前情.
    pub fn save_session_digest(
        &self,
        session_id: &str,
        digest: &Value,
        _source_hash: &str,
    ) -> Result<()> {
        self.get_session(session_id)?
            .ok_or_else(|| LibraryError::Message("会话未找到".into()))?;
        let summary = digest["summary"]
            .as_str()
            .ok_or_else(|| LibraryError::Message("摘要格式无效".into()))?;
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE chat_sessions SET context_summary = ?1, updated_at = ?2 WHERE id = ?3",
                params![summary, iso_now(), session_id],
            )?;
            Ok(())
        })
    }
    pub fn save_chapter_digest(
        &self,
        project_id: &str,
        node_id: &str,
        digest: &Value,
        source_hash: &str,
    ) -> Result<()> {
        let node = self.require_node(project_id, node_id)?;
        self.transaction(|conn| write_chapter_digest(conn, &node, digest, source_hash, ""))
    }
}

/// About forty characters: the first sentence, clipped.
pub(crate) fn brief_of(summary: &str) -> String {
    let end = summary
        .char_indices()
        .find(|(_, ch)| matches!(ch, '。' | '！' | '？' | '\n'))
        .map(|(i, ch)| i + ch.len_utf8())
        .unwrap_or(summary.len());
    summary[..end].chars().take(40).collect()
}

/// A chapter's summary changed: the volume summary above it is out of date.
fn mark_parent_stale(conn: &rusqlite::Connection, node: &crate::OutlineNode) -> Result<()> {
    if let Some(parent) = &node.parent_id {
        conn.execute("UPDATE rolling_summaries SET stale = 1 WHERE node_id = ?1", [parent])?;
    }
    Ok(())
}

fn write_chapter_digest(
    conn: &rusqlite::Connection,
    node: &crate::OutlineNode,
    digest: &Value,
    source_hash: &str,
    child_hash: &str,
) -> Result<()> {
    let now = iso_now();
    let summary = digest["summary"]
        .as_str()
        .ok_or_else(|| LibraryError::Message("摘要格式无效".into()))?;
    let brief = digest["brief"]
        .as_str()
        .filter(|b| !b.trim().is_empty())
        .map(|b| b.chars().take(60).collect::<String>())
        .unwrap_or_else(|| brief_of(summary));
    let authored: bool = conn
        .query_row(
            "SELECT source = 'author' FROM rolling_summaries WHERE node_id = ?1",
            [&node.id],
            |r| r.get(0),
        )
        .optional()?
        .unwrap_or(false);
    if authored {
        // The author's text stays; the generated one only says it may be old.
        conn.execute("UPDATE rolling_summaries SET stale = 1 WHERE node_id = ?1", [&node.id])?;
        return mark_parent_stale(conn, node);
    }
    conn.execute("INSERT INTO rolling_summaries (node_id, project_id, node_title, level, summary, brief, source, stale, child_hash, key_events, character_state_changes, relationship_changes, generated_at, source_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'chapter_text', 0, ?7, ?8, ?9, ?10, ?11, ?12) ON CONFLICT(node_id) DO UPDATE SET summary = excluded.summary, brief = excluded.brief, stale = 0, child_hash = excluded.child_hash, node_title = excluded.node_title, level = excluded.level, key_events = excluded.key_events, character_state_changes = excluded.character_state_changes, relationship_changes = excluded.relationship_changes, generated_at = excluded.generated_at, source_hash = excluded.source_hash", params![node.id, node.project_id, node.title, node.level, summary, brief, child_hash, digest["keyEvents"].to_string(), digest["characterStateChanges"].to_string(), digest["relationshipChanges"].to_string(), now, source_hash])?;
    conn.execute(
        "UPDATE outline_nodes SET ai_summary = ?1, summary_updated_at = ?2 WHERE id = ?3",
        params![summary, now, node.id],
    )?;
    mark_parent_stale(conn, node)
}

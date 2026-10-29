use crate::{Library, LibraryError, Result};
use archilore_blocks::iso_now;
use rusqlite::params;
use serde_json::{json, Value};

impl Library {
    pub fn rolling_summaries(&self, project_id: &str) -> Result<Vec<Value>> {
        self.with_conn(|conn| {
            Ok(conn.prepare("SELECT s.node_id, s.node_title, s.summary, s.key_events, s.character_state_changes, s.relationship_changes FROM rolling_summaries s JOIN outline_nodes n ON n.id = s.node_id WHERE s.project_id = ?1 AND n.deleted_at IS NULL ORDER BY n.sort_order")?
                .query_map([project_id], |r| Ok(json!({"nodeId":r.get::<_,String>(0)?,"nodeTitle":r.get::<_,String>(1)?,"summary":r.get::<_,String>(2)?,"keyEvents":r.get::<_,String>(3)?,"characterStateChanges":r.get::<_,String>(4)?,"relationshipChanges":r.get::<_,String>(5)?})))?
                .collect::<std::result::Result<Vec<_>,_>>()?)
        })
    }

    /// Save memory, never turn extracted candidates into confirmed lore records.
    pub fn save_session_digest(
        &self,
        session_id: &str,
        digest: &Value,
        source_hash: &str,
    ) -> Result<()> {
        let session = self
            .get_session(session_id)?
            .ok_or_else(|| LibraryError::Message("会话未找到".into()))?;
        let node = session
            .node_id
            .as_deref()
            .map(|id| self.require_node(&session.project_id, id))
            .transpose()?;
        let summary = digest["summary"]
            .as_str()
            .ok_or_else(|| LibraryError::Message("摘要格式无效".into()))?;
        self.transaction(|conn| {
            let now = iso_now();
            conn.execute(
                "UPDATE chat_sessions SET context_summary = ?1, updated_at = ?2 WHERE id = ?3",
                params![summary, now, session_id],
            )?;
            if let Some(node) = node {
                write_chapter_digest(conn, &node, digest, source_hash)?;
            }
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
        self.transaction(|conn| write_chapter_digest(conn, &node, digest, source_hash))
    }
}

fn write_chapter_digest(
    conn: &rusqlite::Connection,
    node: &crate::OutlineNode,
    digest: &Value,
    source_hash: &str,
) -> Result<()> {
    let now = iso_now();
    let summary = digest["summary"]
        .as_str()
        .ok_or_else(|| LibraryError::Message("摘要格式无效".into()))?;
    conn.execute("INSERT INTO rolling_summaries (node_id, project_id, node_title, level, summary, key_events, character_state_changes, relationship_changes, generated_at, source_hash) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) ON CONFLICT(node_id) DO UPDATE SET summary = excluded.summary, node_title = excluded.node_title, level = excluded.level, key_events = excluded.key_events, character_state_changes = excluded.character_state_changes, relationship_changes = excluded.relationship_changes, generated_at = excluded.generated_at, source_hash = excluded.source_hash", params![node.id, node.project_id, node.title, node.level, summary, digest["keyEvents"].to_string(), digest["characterStateChanges"].to_string(), digest["relationshipChanges"].to_string(), now, source_hash])?;
    conn.execute(
        "UPDATE outline_nodes SET ai_summary = ?1, summary_updated_at = ?2 WHERE id = ?3",
        params![summary, now, node.id],
    )?;
    Ok(())
}

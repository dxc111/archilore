use crate::{ChatMessage, ChatSession, ChatSessionInput, Library, LibraryError, Result};
use archilore_blocks::iso_now;
use rusqlite::{params, OptionalExtension};
use serde_json::Value;
use uuid::Uuid;

impl Library {
    pub fn update_session_node(&self, id: &str, node_id: Option<&str>) -> Result<()> {
        let session = self
            .get_session(id)?
            .ok_or_else(|| LibraryError::Message("会话未找到".into()))?;
        if let Some(node) = node_id {
            self.require_node(&session.project_id, node)?;
        }
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE chat_sessions SET node_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![node_id, iso_now(), id],
            )?;
            Ok(())
        })
    }

    pub fn update_message(
        &self,
        session_id: &str,
        id: &str,
        content: &str,
        metadata: &Value,
    ) -> Result<ChatMessage> {
        self.transaction(|conn| {
            let message = get_message(conn, id)?;
            if message.session_id != session_id || message.role != "assistant" {
                return Err(LibraryError::Message("续写消息不属于当前会话".into()));
            }
            conn.execute(
                "UPDATE chat_messages SET content = ?1, metadata = ?2 WHERE id = ?3",
                params![content, metadata.to_string(), id],
            )?;
            conn.execute(
                "UPDATE chat_sessions SET active_message_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![id, iso_now(), session_id],
            )?;
            get_message(conn, id)
        })
    }
    pub fn list_sessions(
        &self,
        project_id: &str,
        node_id: Option<&str>,
    ) -> Result<Vec<ChatSession>> {
        self.with_conn(|conn| {
            let mut sql = String::from(
                "SELECT id, project_id, node_id, title, session_type, active_message_id, context_summary, created_at, updated_at
                 FROM chat_sessions WHERE project_id = ?1",
            );
            if node_id.is_some() {
                sql.push_str(" AND (node_id = ?2 OR node_id IS NULL)");
            }
            sql.push_str(" ORDER BY updated_at DESC");
            let mut stmt = conn.prepare(&sql)?;
            let rows = if let Some(node) = node_id {
                stmt.query_map(params![project_id, node], map_session)?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            } else {
                stmt.query_map(params![project_id], map_session)?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            };
            Ok(rows)
        })
    }

    pub fn create_session(&self, input: ChatSessionInput) -> Result<ChatSession> {
        let project_id = input
            .project_id
            .clone()
            .ok_or_else(|| LibraryError::Message("projectId required".into()))?;
        self.with_conn(|conn| {
            let id = input.id.clone().unwrap_or_else(|| Uuid::new_v4().to_string());
            let title = input.title.clone().unwrap_or_else(|| "新灵感会话".into());
            let session_type = input.session_type.clone().unwrap_or_else(|| "cowrite".into());
            let now = iso_now();
            conn.execute(
                "INSERT INTO chat_sessions (id, project_id, node_id, title, session_type, context_summary, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, '', ?6, ?6)",
                params![id, project_id, input.node_id, title, session_type, now],
            )?;
            get_session(conn, &id)
        })
    }

    pub fn get_session(&self, id: &str) -> Result<Option<ChatSession>> {
        self.with_conn(|conn| get_session_optional(conn, id))
    }

    pub fn update_session_title(&self, id: &str, title: &str) -> Result<ChatSession> {
        self.with_conn(|conn| {
            let now = iso_now();
            conn.execute(
                "UPDATE chat_sessions SET title = ?1, updated_at = ?2 WHERE id = ?3",
                params![title, now, id],
            )?;
            get_session(conn, id)
        })
    }

    pub fn set_context_summary(&self, id: &str, summary: &str) -> Result<()> {
        self.with_conn(|conn| {
            let now = iso_now();
            conn.execute(
                "UPDATE chat_sessions SET context_summary = ?1, updated_at = ?2 WHERE id = ?3",
                params![summary, now, id],
            )?;
            Ok(())
        })
    }

    pub fn set_active_message(&self, session_id: &str, message_id: &str) -> Result<()> {
        self.with_conn(|conn| {
            if get_message(conn, message_id)?.session_id != session_id {
                return Err(LibraryError::Message("消息不属于当前会话".into()));
            }
            let now = iso_now();
            conn.execute(
                "UPDATE chat_sessions SET active_message_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![message_id, now, session_id],
            )?;
            Ok(())
        })
    }

    pub fn delete_session(&self, id: &str) -> Result<bool> {
        self.with_conn(|conn| {
            let n = conn.execute("DELETE FROM chat_sessions WHERE id = ?1", [id])?;
            Ok(n > 0)
        })
    }

    pub fn append_message(
        &self,
        session_id: &str,
        parent_id: Option<&str>,
        role: &str,
        content: &str,
        metadata: &Value,
    ) -> Result<ChatMessage> {
        self.transaction(|conn| {
            if let Some(parent) = parent_id { if get_message(conn, parent)?.session_id != session_id { return Err(LibraryError::Message("父消息不属于当前会话".into())); } }
            let id = Uuid::new_v4().to_string();
            let now = iso_now();
            let meta = serde_json::to_string(metadata)?;
            conn.execute(
                "INSERT INTO chat_messages
                 (id, session_id, parent_id, role, content, tokens_count, is_pruned, metadata, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0, 0, ?6, ?7)",
                params![id, session_id, parent_id, role, content, meta, now],
            )?;
            let now2 = iso_now();
            conn.execute(
                "UPDATE chat_sessions SET active_message_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![id, now2, session_id],
            )?;
            get_message(conn, &id)
        })
    }

    pub fn list_messages(&self, session_id: &str) -> Result<Vec<ChatMessage>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, session_id, parent_id, role, content, tool_calls, tool_call_id, tokens_count, is_pruned, metadata, created_at
                 FROM chat_messages WHERE session_id = ?1 ORDER BY created_at ASC",
            )?;
            let rows = stmt
                .query_map([session_id], map_message)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn active_path(&self, session_id: &str) -> Result<Vec<ChatMessage>> {
        let session = self
            .get_session(session_id)?
            .ok_or_else(|| LibraryError::Message("session not found".into()))?;
        let all = self.list_messages(session_id)?;
        Ok(walk_active_path(&all, session.active_message_id.as_deref()))
    }

    pub fn switch_branch(&self, session_id: &str, message_id: &str) -> Result<bool> {
        self.set_active_message(session_id, message_id)?;
        Ok(true)
    }

    /// Fold tool-result bodies older than `keep_recent_turns` assistant turns.
    pub fn prune_tool_results(&self, session_id: &str, keep_recent_turns: i64) -> Result<usize> {
        let messages = self.active_path(session_id)?;
        let turn_starts: Vec<usize> = messages
            .iter()
            .enumerate()
            .filter(|(_, m)| m.role == "user")
            .map(|(index, _)| index)
            .collect();
        let keep = keep_recent_turns.max(0) as usize;
        let cutoff = if keep == 0 {
            messages.len()
        } else {
            turn_starts
                .get(turn_starts.len().saturating_sub(keep))
                .copied()
                .unwrap_or(0)
        };
        let mut pruned = 0usize;
        self.with_conn(|conn| {
            for msg in &messages[..cutoff] {
                let kind = msg
                    .metadata
                    .get("kind")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if msg.role == "tool" || kind == "tool_result" {
                    if msg.is_pruned == 0 {
                        let summary = format!("[工具结果已折叠: {}]", first_line(&msg.content));
                        conn.execute(
                            "UPDATE chat_messages SET content = ?1, is_pruned = 1 WHERE id = ?2",
                            params![summary, msg.id],
                        )?;
                        pruned += 1;
                    }
                }
            }
            Ok(pruned)
        })
    }
}

pub fn walk_active_path(messages: &[ChatMessage], active_id: Option<&str>) -> Vec<ChatMessage> {
    let Some(active) = active_id else {
        return messages.to_vec();
    };
    let mut by_id = std::collections::HashMap::new();
    for m in messages {
        by_id.insert(m.id.as_str(), m);
    }
    let mut chain = Vec::new();
    let mut cursor = Some(active);
    let mut guard = 0;
    while let Some(id) = cursor {
        guard += 1;
        if guard > 10_000 {
            break;
        }
        let Some(msg) = by_id.get(id) else { break };
        chain.push((*msg).clone());
        cursor = msg.parent_id.as_deref();
    }
    chain.reverse();
    chain
}

fn first_line(text: &str) -> String {
    let line = text.lines().next().unwrap_or("");
    let mut s: String = line.chars().take(48).collect();
    if line.chars().count() > 48 {
        s.push('…');
    }
    s
}

fn map_session(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatSession> {
    Ok(ChatSession {
        id: row.get(0)?,
        project_id: row.get(1)?,
        node_id: row.get(2)?,
        title: row.get(3)?,
        session_type: row.get(4)?,
        active_message_id: row.get(5)?,
        context_summary: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

fn map_message(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatMessage> {
    let raw: String = row.get(9)?;
    let metadata = serde_json::from_str(&raw).unwrap_or_else(|_| serde_json::json!({}));
    Ok(ChatMessage {
        id: row.get(0)?,
        session_id: row.get(1)?,
        parent_id: row.get(2)?,
        role: row.get(3)?,
        content: row.get(4)?,
        tool_calls: row.get(5)?,
        tool_call_id: row.get(6)?,
        tokens_count: row.get(7)?,
        is_pruned: row.get(8)?,
        metadata,
        created_at: row.get(10)?,
    })
}

fn get_session(conn: &rusqlite::Connection, id: &str) -> Result<ChatSession> {
    get_session_optional(conn, id)?
        .ok_or_else(|| LibraryError::Message(format!("session not found: {id}")))
}

fn get_session_optional(conn: &rusqlite::Connection, id: &str) -> Result<Option<ChatSession>> {
    conn.query_row(
        "SELECT id, project_id, node_id, title, session_type, active_message_id, context_summary, created_at, updated_at
         FROM chat_sessions WHERE id = ?1",
        [id],
        map_session,
    )
    .optional()
    .map_err(Into::into)
}

fn get_message(conn: &rusqlite::Connection, id: &str) -> Result<ChatMessage> {
    conn.query_row(
        "SELECT id, session_id, parent_id, role, content, tool_calls, tool_call_id, tokens_count, is_pruned, metadata, created_at
         FROM chat_messages WHERE id = ?1",
        [id],
        map_message,
    )
    .optional()?
    .ok_or_else(|| LibraryError::Message(format!("message not found: {id}")))
}

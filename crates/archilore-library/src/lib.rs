//! Archilore library: workspaces, projects, outline, axioms.
//! Opened on first use — never in process setup.

mod chat;
mod export;
mod lore;
mod memory;
mod models;
mod outline;
mod projects;
mod story;
mod txt;
mod vault;
mod workspaces;

pub use chat::*;
pub use export::{export_manuscript, prose_text};
pub use models::*;
pub use story::validate_story_draft;
pub use txt::analyze_txt_file;

use archilore_blocks::iso_now;
use rusqlite::{Connection, OptionalExtension};
use rusqlite_migration::{Migrations, M};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum LibraryError {
    #[error("sqlite: {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("migration: {0}")]
    Migration(#[from] rusqlite_migration::Error),
    #[error("blocks: {0}")]
    Blocks(#[from] archilore_blocks::BlockError),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Message(String),
}

pub type Result<T> = std::result::Result<T, LibraryError>;

/// Lazily opened library. Callers obtain it on first command.
pub struct Library {
    conn: Mutex<Connection>,
    data_root: PathBuf,
}

impl Library {
    pub fn open(db_path: &Path, data_root: PathBuf) -> Result<Self> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| LibraryError::Message(e.to_string()))?;
        }
        let mut conn = Connection::open(db_path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        migrate(&mut conn)?;
        ensure_default_workspace(&conn)?;
        Ok(Self {
            conn: Mutex::new(conn),
            data_root,
        })
    }

    pub fn data_root(&self) -> &Path {
        &self.data_root
    }

    pub(crate) fn with_conn<T>(&self, f: impl FnOnce(&Connection) -> Result<T>) -> Result<T> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| LibraryError::Message("db lock poisoned".into()))?;
        f(&conn)
    }

    pub(crate) fn transaction<T>(&self, f: impl FnOnce(&Connection) -> Result<T>) -> Result<T> {
        self.with_conn(|conn| {
            let tx = conn.unchecked_transaction()?;
            let result = f(&tx)?;
            tx.commit()?;
            Ok(result)
        })
    }
}

fn migrations() -> Migrations<'static> {
    Migrations::new(vec![
        M::up(
            r#"
        CREATE TABLE IF NOT EXISTS workspaces (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          color TEXT NOT NULL DEFAULT '#0ea5e9',
          icon TEXT NOT NULL DEFAULT 'Sparkles',
          is_default INTEGER NOT NULL DEFAULT 0,
          vault_path TEXT NOT NULL DEFAULT '',
          settings TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          workspace_id TEXT NOT NULL DEFAULT 'default',
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          template TEXT NOT NULL DEFAULT 'novel',
          settings TEXT NOT NULL DEFAULT '{}',
          deleted_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS axioms (
          id TEXT PRIMARY KEY,
          project_id TEXT,
          workspace_id TEXT NOT NULL DEFAULT 'default',
          scope TEXT NOT NULL DEFAULT 'project',
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'custom',
          enabled INTEGER NOT NULL DEFAULT 1,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS outline_nodes (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          parent_id TEXT,
          title TEXT NOT NULL,
          level TEXT NOT NULL DEFAULT 'chapter',
          sort_order INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'idea',
          synopsis TEXT NOT NULL DEFAULT '',
          word_count INTEGER NOT NULL DEFAULT 0,
          ai_summary TEXT,
          summary_updated_at TEXT,
          location TEXT,
          timeline TEXT,
          tags TEXT NOT NULL DEFAULT '[]',
          notes TEXT NOT NULL DEFAULT '',
          deleted_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (parent_id) REFERENCES outline_nodes(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);
        CREATE INDEX IF NOT EXISTS idx_projects_deleted ON projects(deleted_at);
        CREATE INDEX IF NOT EXISTS idx_outline_project ON outline_nodes(project_id);
        CREATE INDEX IF NOT EXISTS idx_outline_parent ON outline_nodes(parent_id);
        CREATE INDEX IF NOT EXISTS idx_outline_deleted ON outline_nodes(deleted_at);
        "#,
        ),
        M::up(
            r#"
        CREATE TABLE IF NOT EXISTS chat_sessions (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          node_id TEXT,
          title TEXT NOT NULL DEFAULT '新灵感会话',
          session_type TEXT NOT NULL DEFAULT 'cowrite',
          active_message_id TEXT,
          context_summary TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS chat_messages (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          parent_id TEXT,
          role TEXT NOT NULL,
          content TEXT NOT NULL,
          tool_calls TEXT,
          tool_call_id TEXT,
          tokens_count INTEGER NOT NULL DEFAULT 0,
          is_pruned INTEGER NOT NULL DEFAULT 0,
          metadata TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (parent_id) REFERENCES chat_messages(id) ON DELETE SET NULL
        );
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_project ON chat_sessions(project_id);
        CREATE INDEX IF NOT EXISTS idx_chat_sessions_node ON chat_sessions(node_id);
        CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id);
        CREATE INDEX IF NOT EXISTS idx_chat_messages_parent ON chat_messages(parent_id);
        "#,
        ),
        M::up(
            r#"
        CREATE TABLE IF NOT EXISTS characters (
          id TEXT PRIMARY KEY,
          project_id TEXT,
          workspace_id TEXT NOT NULL DEFAULT 'default',
          scope TEXT NOT NULL DEFAULT 'project',
          name TEXT NOT NULL,
          aliases TEXT NOT NULL DEFAULT '[]',
          role TEXT NOT NULL DEFAULT 'supporting',
          summary TEXT NOT NULL DEFAULT '',
          appearance TEXT NOT NULL DEFAULT '',
          visual_anchor_prompt TEXT NOT NULL DEFAULT '',
          personality TEXT NOT NULL DEFAULT '[]',
          backstory TEXT NOT NULL DEFAULT '',
          motivation TEXT NOT NULL DEFAULT '',
          weaknesses TEXT NOT NULL DEFAULT '[]',
          abilities TEXT NOT NULL DEFAULT '[]',
          constraints TEXT NOT NULL DEFAULT '[]',
          current_state TEXT NOT NULL DEFAULT '{}',
          voice_config TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);

        CREATE TABLE IF NOT EXISTS relationships (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          source_id TEXT NOT NULL,
          target_id TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'custom',
          description TEXT NOT NULL DEFAULT '',
          affinity INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (source_id) REFERENCES characters(id) ON DELETE CASCADE,
          FOREIGN KEY (target_id) REFERENCES characters(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS locations (
          id TEXT PRIMARY KEY,
          project_id TEXT,
          workspace_id TEXT NOT NULL DEFAULT 'default',
          scope TEXT NOT NULL DEFAULT 'project',
          name TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'location',
          summary TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          visual_anchor_prompt TEXT NOT NULL DEFAULT '',
          factions TEXT NOT NULL DEFAULT '[]',
          rules TEXT NOT NULL DEFAULT '[]',
          first_appearance_node_id TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_locations_project ON locations(project_id);

        CREATE TABLE IF NOT EXISTS plot_hooks (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'main_mystery',
          importance TEXT NOT NULL DEFAULT 'major',
          status TEXT NOT NULL DEFAULT 'planted',
          planted_node_id TEXT,
          expected_node_id TEXT,
          resolved_node_id TEXT,
          breadcrumbs TEXT NOT NULL DEFAULT '[]',
          resolution_notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_plot_hooks_project ON plot_hooks(project_id);

        CREATE TABLE IF NOT EXISTS pending_mentions (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL,
          node_id TEXT,
          name TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        "#,
        ),
        M::up(
            r#"
        CREATE TABLE node_characters (
          node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
          character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
          PRIMARY KEY (node_id, character_id)
        );
        CREATE TABLE foreshadowing (
          id TEXT PRIMARY KEY,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          node_id TEXT NOT NULL REFERENCES outline_nodes(id) ON DELETE CASCADE,
          description TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'plant',
          linked_id TEXT REFERENCES foreshadowing(id) ON DELETE SET NULL,
          resolved INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_foreshadowing_project ON foreshadowing(project_id);
        CREATE TABLE rolling_summaries (
          node_id TEXT PRIMARY KEY REFERENCES outline_nodes(id) ON DELETE CASCADE,
          project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          node_title TEXT NOT NULL,
          level TEXT NOT NULL,
          summary TEXT NOT NULL,
          key_events TEXT NOT NULL DEFAULT '[]',
          character_state_changes TEXT NOT NULL DEFAULT '[]',
          relationship_changes TEXT NOT NULL DEFAULT '[]',
          generated_at TEXT NOT NULL,
          source_hash TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX idx_summaries_project ON rolling_summaries(project_id);
    "#,
        ),
    ])
}

fn migrate(conn: &mut Connection) -> Result<()> {
    migrations().to_latest(conn)?;
    Ok(())
}

fn ensure_default_workspace(conn: &Connection) -> Result<()> {
    let exists: Option<String> = conn
        .query_row("SELECT id FROM workspaces WHERE id = 'default'", [], |r| {
            r.get(0)
        })
        .optional()?;
    if exists.is_none() {
        let now = iso_now();
        conn.execute(
            "INSERT INTO workspaces (id, name, description, color, icon, is_default, vault_path, settings, created_at, updated_at)
             VALUES ('default', '主创世宇宙', '', '#0ea5e9', 'Sparkles', 1, '', '{}', ?1, ?1)",
            [&now],
        )?;
    }
    Ok(())
}

pub fn parse_settings(raw: &str) -> serde_json::Value {
    serde_json::from_str(raw).unwrap_or_else(|_| serde_json::json!({}))
}

#[cfg(test)]
mod migration_upgrade_tests {
    use super::*;
    #[test]
    fn version_three_data_survives_additive_memory_migration() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("old.db");
        let mut conn = Connection::open(&path).unwrap();
        migrations().to_version(&mut conn, 3).unwrap();
        conn.execute(
            "INSERT INTO workspaces (id,name) VALUES ('old','原宇宙')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO projects (id,workspace_id,name) VALUES ('book','old','原作品')",
            [],
        )
        .unwrap();
        conn.execute("INSERT INTO outline_nodes (id,project_id,title,level,ai_summary) VALUES ('chapter','book','原章节','chapter','原摘要')", []).unwrap();
        drop(conn);
        let lib = Library::open(&path, dir.path().into()).unwrap();
        assert_eq!(
            lib.open_project("book").unwrap().unwrap().project.name,
            "原作品"
        );
        assert_eq!(
            lib.require_node("book", "chapter")
                .unwrap()
                .ai_summary
                .as_deref(),
            Some("原摘要")
        );
        assert!(lib.rolling_summaries("book").unwrap().is_empty());
        lib.with_conn(|c| {
            assert_eq!(
                c.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))?,
                4
            );
            Ok(())
        })
        .unwrap();
    }
}

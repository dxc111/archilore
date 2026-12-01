//! Archilore library: series, books (projects), outline, lore.
//! Opened on first use — never in process setup.

mod chat;
mod drafts;
mod entries;
mod export;
mod lore;
mod memory;
mod plan;
mod plan_text;
mod proposals;
mod reads;
mod search;
mod snapshots;
mod states;
mod models;
mod outline;
mod projects;
mod story;
mod touches;
mod txt;
mod vault;
mod series;

pub use chat::*;
pub use drafts::DraftMark;
pub use entries::ENTRY_KINDS;
pub use plan::{content_hash, Beat, BeatInput, PlanChain, BEAT_STATUSES};
pub use plan_text::{parse_plan_text, ApplyPlanResult, ParsedChapter, ParsedPlan, ParsedVolume};
pub use proposals::PROPOSAL_KINDS;
pub use reads::ChapterRead;
pub use search::paragraphs;
pub use states::StateMap;
pub use touches::{ThreadTouch, TOUCH_KINDS};
pub use export::{export_manuscript, prose_text};
pub use models::*;
pub use story::validate_story_draft;
pub use txt::analyze_txt_file;

use archilore_blocks::iso_now;
use rusqlite::Connection;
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

/// 发布前只有一条建表迁移，表结构直接改在 `schema.sql` 里。
/// 正式发布后，结构变更才追加新的 `M::up`，并且不再修改已发布的迁移。
fn migrations() -> Migrations<'static> {
    Migrations::new(vec![M::up(include_str!("schema.sql"))])
}

fn migrate(conn: &mut Connection) -> Result<()> {
    migrations().to_latest(conn)?;
    Ok(())
}

pub fn parse_settings(raw: &str) -> serde_json::Value {
    serde_json::from_str(raw).unwrap_or_else(|_| serde_json::json!({}))
}

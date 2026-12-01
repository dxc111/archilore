//! Public packet types and re-exports.

pub use super::assemble::{build_packet, build_reference_packet};
pub use crate::jobs::Mode;
use archilore_library::ChatMessage;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// L0 complete … L5 minimal.
pub const MAX_LEVEL: u8 = 5;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cursor {
    pub node_id: String,
    /// UTF-16 offset in the chapter's plain text (blank line between paragraphs).
    pub offset: usize,
    /// Up to 32 characters right before the cursor, to re-find it.
    #[serde(default)]
    pub quote_before: String,
}

/// The editor's own text around the cursor, used when the saved chapter does
/// not match (e.g. the last save failed).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProseFallback {
    #[serde(default)]
    pub before: String,
    #[serde(default)]
    pub after: String,
}

pub struct PacketInput<'a> {
    pub project_id: &'a str,
    pub node_id: Option<&'a str>,
    pub mode: Mode,
    /// The active branch before this turn.
    pub history: &'a [ChatMessage],
    /// The author's words this turn.
    pub request: &'a str,
    pub selection: Option<&'a str>,
    pub cursor: Option<&'a Cursor>,
    pub fallback: Option<&'a ProseFallback>,
    pub attached: &'a [String],
    /// When continuing a paused draft: its ending.
    pub draft_tail: Option<&'a str>,
    /// Whether read tools are offered this turn.
    pub tools: bool,
    /// Technique packs read earlier in this session: kept in the stable
    /// prefix from now on instead of being fetched again (§11).
    pub session_skills: &'a [String],
}

#[derive(Debug, Clone)]
pub struct Packet {
    pub system: String,
    /// (role, content), alternating and starting with `user`.
    pub history: Vec<(String, String)>,
    pub final_user: String,
    pub level: u8,
    pub tokens: usize,
    /// Plain sentences for the panel: what this turn left out.
    pub omissions: Vec<String>,
    pub provenance: Value,
}

#[derive(Debug)]
pub enum PacketError {
    Library(String),
    TooLarge { needed: usize, available: usize },
}

impl std::fmt::Display for PacketError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PacketError::Library(reason) => write!(f, "{reason}"),
            PacketError::TooLarge { needed, available } => write!(
                f,
                "这次的材料放不下：最少也要约 {needed} 个 token，所选模型这次最多能放 {available} 个。可以换一个窗口更大的模型、缩短选段或本轮要求，或在模型设置里核对这个模型的窗口；规则很多时，可以先停用一部分。"
            ),
        }
    }
}

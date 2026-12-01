use serde::{Deserialize, Serialize};
use serde_json::Value;

/// An optional group of books that share lore and writing style.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Series {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub settings: Value,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SeriesInput {
    pub id: Option<String>,
    pub name: Option<String>,
    pub description: Option<String>,
    pub color: Option<String>,
    pub settings: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    /// `None` for a standalone book.
    pub series_id: Option<String>,
    pub name: String,
    pub description: String,
    pub premise: String,
    pub premise_origin: String,
    pub template: String,
    pub settings: Value,
    pub deleted_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProjectInput {
    pub id: Option<String>,
    /// Only read on creation; use `set_project_series` to move a book later.
    pub series_id: Option<String>,
    pub name: Option<String>,
    pub description: Option<String>,
    pub premise: Option<String>,
    pub premise_origin: Option<String>,
    pub template: Option<String>,
    pub settings: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Axiom {
    pub id: String,
    pub project_id: String,
    /// `project` or `series` (shared with the other books of its series).
    pub scope: String,
    pub title: String,
    pub content: String,
    pub category: String,
    pub enabled: bool,
    pub sort_order: i64,
    pub created_at: String,
    /// `always`: in every turn; `auto`: when the turn mentions it; `never`.
    pub context_mode: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectOpenResult {
    #[serde(flatten)]
    pub project: Project,
    pub axioms: Vec<Axiom>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutlineNode {
    pub id: String,
    pub project_id: String,
    pub parent_id: Option<String>,
    pub title: String,
    pub level: String,
    pub order: i64,
    pub status: String,
    pub synopsis: String,
    pub synopsis_origin: String,
    pub ending: String,
    pub handoff_note: String,
    pub content_block_ids: Vec<String>,
    pub word_count: i64,
    pub character_ids: Vec<String>,
    pub location: String,
    pub timeline: String,
    pub foreshadowing: Vec<Value>,
    pub tags: Vec<Value>,
    pub notes: String,
    pub deleted_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
    /// Scene card: point-of-view character, what the scene must move, what
    /// stands in the way, how it ends, and a target length.
    pub pov_character_id: Option<String>,
    pub goal: String,
    pub conflict: String,
    pub outcome: String,
    pub target_words: i64,
    pub child_ids: Vec<String>,
    pub children: Vec<OutlineNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutlineLoadResult {
    pub roots: Vec<OutlineNode>,
    pub project_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct OutlineNodeInput {
    pub id: Option<String>,
    pub project_id: Option<String>,
    /// `None` leaves the parent unchanged. `Some(None)` moves the node to the root.
    #[serde(
        default,
        deserialize_with = "nullable_update",
        skip_serializing_if = "Option::is_none"
    )]
    pub parent_id: Option<Option<String>>,
    pub title: Option<String>,
    pub level: Option<String>,
    pub order: Option<i64>,
    pub synopsis: Option<String>,
    pub synopsis_origin: Option<String>,
    pub ending: Option<String>,
    pub handoff_note: Option<String>,
    pub status: Option<String>,
    pub location: Option<String>,
    pub notes: Option<String>,
    pub timeline: Option<String>,
    pub character_ids: Option<Vec<String>>,
    pub tags: Option<Vec<String>>,
    pub goal: Option<String>,
    pub conflict: Option<String>,
    pub outcome: Option<String>,
    pub target_words: Option<i64>,
    /// `None` leaves it; `Some(None)` clears the point-of-view character.
    #[serde(
        default,
        deserialize_with = "nullable_update",
        skip_serializing_if = "Option::is_none"
    )]
    pub pov_character_id: Option<Option<String>>,
}

/// Missing fields leave the stored value alone; a present null clears it.
pub(crate) fn nullable_update<'de, D, T>(
    deserializer: D,
) -> std::result::Result<Option<Option<T>>, D::Error>
where
    D: serde::Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::<T>::deserialize(deserializer).map(Some)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Success {
    pub success: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SuccessCount {
    pub success: bool,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutlineRestoreResult {
    pub success: bool,
    pub restored_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutlineDestroyResult {
    pub success: bool,
    pub destroyed_count: usize,
}

/// A trashed outline row plus the names the recycle bin shows.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashedOutlineNode {
    #[serde(flatten)]
    pub node: OutlineNode,
    pub project_name: String,
    pub parent_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSession {
    pub id: String,
    pub project_id: String,
    pub node_id: Option<String>,
    pub title: String,
    pub session_type: String,
    pub active_message_id: Option<String>,
    pub context_summary: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ChatSessionInput {
    pub id: Option<String>,
    pub project_id: Option<String>,
    pub node_id: Option<String>,
    pub title: Option<String>,
    pub session_type: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSessionUpdate {
    pub title: Option<String>,
    pub context_summary: Option<String>,
    #[serde(default, deserialize_with = "nullable_update")]
    pub node_id: Option<Option<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub id: String,
    pub session_id: String,
    pub parent_id: Option<String>,
    pub role: String,
    pub content: String,
    pub tool_calls: Option<String>,
    pub tool_call_id: Option<String>,
    pub tokens_count: i64,
    pub is_pruned: i64,
    pub metadata: Value,
    pub created_at: String,
}

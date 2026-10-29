use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub description: String,
    pub color: String,
    pub icon: String,
    pub is_default: bool,
    pub vault_path: String,
    pub settings: Value,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInput {
    pub id: Option<String>,
    pub name: Option<String>,
    pub description: Option<String>,
    pub color: Option<String>,
    pub icon: Option<String>,
    pub vault_path: Option<String>,
    pub settings: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub workspace_id: String,
    pub name: String,
    pub description: String,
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
    pub workspace_id: Option<String>,
    pub name: Option<String>,
    pub description: Option<String>,
    pub template: Option<String>,
    pub settings: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Axiom {
    pub id: String,
    pub project_id: Option<String>,
    pub workspace_id: String,
    pub scope: String,
    pub title: String,
    pub content: String,
    pub category: String,
    pub enabled: bool,
    pub sort_order: i64,
    pub created_at: String,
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
    pub content_block_ids: Vec<String>,
    pub word_count: i64,
    pub ai_summary: Option<String>,
    pub summary_updated_at: Option<String>,
    pub character_ids: Vec<String>,
    pub location: String,
    pub timeline: String,
    pub foreshadowing: Vec<Value>,
    pub tags: Vec<Value>,
    pub notes: String,
    pub deleted_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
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
    pub status: Option<String>,
    pub location: Option<String>,
    pub notes: Option<String>,
    pub timeline: Option<String>,
    pub character_ids: Option<Vec<String>>,
    pub tags: Option<Vec<String>>,
    #[serde(
        default,
        deserialize_with = "nullable_update",
        skip_serializing_if = "Option::is_none"
    )]
    pub ai_summary: Option<Option<String>>,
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

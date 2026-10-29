use crate::NarrativeError;
use archilore_library::Library;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterDraft {
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default = "supporting")]
    pub role: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub appearance: String,
    #[serde(default, alias = "visual_anchor")]
    pub visual_anchor_prompt: String,
    #[serde(default)]
    pub personality: Vec<String>,
    #[serde(default)]
    pub backstory: String,
    #[serde(default)]
    pub motivation: String,
    #[serde(default)]
    pub weaknesses: Vec<String>,
    #[serde(default)]
    pub abilities: Vec<AbilityDraft>,
    #[serde(default)]
    pub constraints: Vec<String>,
    #[serde(default)]
    pub relation_to_active_characters: Vec<RelationDraft>,
}
fn supporting() -> String {
    "supporting".into()
}

#[derive(Deserialize, Serialize)]
pub struct AbilityDraft {
    pub name: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RelationDraft {
    pub target_character_name: String,
    pub relation_type: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocationDraft {
    pub name: String,
    #[serde(default = "landmark", rename = "type")]
    pub kind: String,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub visual_anchor_prompt: String,
    #[serde(default)]
    pub factions: Vec<String>,
    #[serde(default)]
    pub rules: Vec<String>,
    #[serde(default)]
    pub first_appearance_node_id: Option<String>,
}
fn landmark() -> String {
    "landmark".into()
}

pub fn character_proposal(
    library: &Library,
    project: &str,
    value: Value,
) -> Result<Value, NarrativeError> {
    let mut draft: CharacterDraft = serde_json::from_value(value).map_err(invalid)?;
    draft.name = draft.name.trim().into();
    if draft.name.is_empty()
        || ![
            "protagonist",
            "antagonist",
            "supporting",
            "minor",
            "narrator",
        ]
        .contains(&draft.role.as_str())
    {
        return Err(invalid("人物名称或角色类型无效"));
    }
    let proposal = serde_json::to_value(draft).map_err(invalid)?;
    let existing = library
        .find_character_match(project, &proposal)
        .map_err(invalid)?;
    if existing.is_none()
        && ["summary", "visualAnchorPrompt"]
            .iter()
            .any(|key| proposal[key].as_str().unwrap_or("").trim().is_empty())
    {
        return Err(invalid("新人物提议需要简介和视觉锚点"));
    }
    let match_type = if existing.as_ref().is_some_and(|p| {
        p["name"].as_str().map(|n| n.trim().to_lowercase())
            == proposal["name"].as_str().map(str::to_lowercase)
    }) {
        "exact_name"
    } else {
        "alias"
    };
    Ok(
        json!({"proposal": proposal, "isNew": existing.is_none(), "existingMatch": existing.map(|p| json!({"id":p["id"],"name":p["name"],"matchType":match_type}))}),
    )
}

pub fn location_proposal(
    library: &Library,
    project: &str,
    value: Value,
) -> Result<Value, NarrativeError> {
    let mut draft: LocationDraft = serde_json::from_value(value).map_err(invalid)?;
    draft.name = draft.name.trim().into();
    if draft.name.is_empty()
        || !["landmark", "interior", "exterior", "realm"].contains(&draft.kind.as_str())
    {
        return Err(invalid("地点名称或类型无效"));
    }
    if let Some(node) = &draft.first_appearance_node_id {
        library.require_node(project, node).map_err(invalid)?;
    }
    let existing = library
        .find_location_match(project, &draft.name)
        .map_err(invalid)?;
    if existing.is_none()
        && (draft.summary.trim().is_empty() || draft.visual_anchor_prompt.trim().is_empty())
    {
        return Err(invalid("新地点提议需要简介和视觉锚点"));
    }
    Ok(
        json!({"proposal":draft,"isNew":existing.is_none(),"existingMatch": existing.map(|p| json!({"id":p["id"],"name":p["name"],"matchType":"exact_name"}))}),
    )
}

pub(crate) fn invalid(error: impl std::fmt::Display) -> NarrativeError {
    NarrativeError::Message(error.to_string())
}

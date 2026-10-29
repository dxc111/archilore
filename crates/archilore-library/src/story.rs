//! Commit a confirmed story draft. The preview itself does not write.

use crate::{iso_now, Library, LibraryError, OutlineNodeInput, ProjectInput, Result};
use archilore_blocks::ContentBlock;
use serde_json::{json, Value};

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoryDraft {
    project_name: String,
    axioms: Vec<StoryAxiom>,
    protagonist: StoryPerson,
    outline: StoryOutline,
}
#[derive(serde::Deserialize)]
struct StoryAxiom {
    title: String,
    content: String,
    category: String,
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoryPerson {
    name: String,
    summary: String,
    visual_anchor_prompt: String,
    aliases: Vec<String>,
    personality: Vec<String>,
    abilities: Vec<StoryAbility>,
}
#[derive(serde::Deserialize)]
struct StoryAbility {
    name: String,
    description: String,
}
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoryOutline {
    volume_title: String,
    chapters: Vec<StoryChapter>,
}
#[derive(serde::Deserialize)]
struct StoryChapter {
    title: String,
    synopsis: String,
}

pub fn validate_story_draft(value: &Value) -> Result<()> {
    let draft: StoryDraft = serde_json::from_value(value.clone())?;
    let invalid = draft.project_name.trim().is_empty()
        || draft.protagonist.name.trim().is_empty()
        || draft.protagonist.summary.trim().is_empty()
        || draft.protagonist.visual_anchor_prompt.trim().is_empty()
        || draft
            .protagonist
            .aliases
            .iter()
            .chain(&draft.protagonist.personality)
            .any(|v| v.trim().is_empty())
        || draft
            .protagonist
            .abilities
            .iter()
            .any(|v| v.name.trim().is_empty() || v.description.trim().is_empty())
        || draft.outline.volume_title.trim().is_empty()
        || draft.outline.chapters.is_empty()
        || draft
            .outline
            .chapters
            .iter()
            .any(|v| v.title.trim().is_empty() || v.synopsis.trim().is_empty())
        || draft.axioms.iter().any(|v| {
            v.title.trim().is_empty()
                || v.content.trim().is_empty()
                || ![
                    "power",
                    "physics",
                    "geography",
                    "society",
                    "history",
                    "constraint",
                    "custom",
                ]
                .contains(&v.category.as_str())
        });
    if invalid {
        return Err(LibraryError::Message(
            "开书草案缺少有效的书名、人物、法则或章节，请重新生成".into(),
        ));
    }
    Ok(())
}

fn text(value: Option<&Value>, default: &str) -> String {
    value
        .and_then(|item| item.as_str())
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .unwrap_or(default)
        .to_string()
}

fn selected(value: &Value, key: &str) -> bool {
    value
        .get(key)
        .and_then(|item| item.as_bool())
        .unwrap_or(false)
}

impl Library {
    pub fn commit_story_draft(
        &self,
        draft: &Value,
        selection: &Value,
        workspace_id: Option<&str>,
        template: Option<&str>,
    ) -> Result<Value> {
        validate_story_draft(draft)?;
        let template = template.unwrap_or("novel");
        let project_name = text(draft.get("projectName"), "未命名作品");
        let project = self.create_project(ProjectInput {
            workspace_id: workspace_id.map(str::to_string),
            name: Some(project_name.clone()),
            template: Some(template.to_string()),
            description: Some(String::new()),
            ..Default::default()
        })?;

        if selected(selection, "axioms") {
            let titles = selection
                .get("axiomTitles")
                .and_then(|item| item.as_array());
            if let Some(axioms) = draft.get("axioms").and_then(|item| item.as_array()) {
                for (index, axiom) in axioms.iter().enumerate() {
                    let title = text(axiom.get("title"), "");
                    if title.is_empty() {
                        continue;
                    }
                    if let Some(titles) = titles {
                        let allowed = titles
                            .iter()
                            .any(|item| item.as_str() == Some(title.as_str()));
                        if !allowed {
                            continue;
                        }
                    }
                    self.create_axiom(json!({
                        "projectId": project.id,
                        "workspaceId": project.workspace_id,
                        "title": title,
                        "content": text(axiom.get("content"), ""),
                        "category": text(axiom.get("category"), "custom"),
                        "sortOrder": index,
                    }))?;
                }
            }
        }

        if selected(selection, "protagonist") {
            if let Some(person) = draft.get("protagonist") {
                let name = text(person.get("name"), "");
                if !name.is_empty() {
                    self.create_character(json!({
                        "projectId": project.id,
                        "workspaceId": project.workspace_id,
                        "name": name,
                        "aliases": person.get("aliases").cloned().unwrap_or(json!([])),
                        "role": "protagonist",
                        "summary": text(person.get("summary"), ""),
                        "appearance": text(person.get("appearance"), ""),
                        "visualAnchorPrompt": text(person.get("visualAnchorPrompt"), ""),
                        "personality": person.get("personality").cloned().unwrap_or(json!([])),
                        "backstory": text(person.get("backstory"), ""),
                        "motivation": text(person.get("motivation"), ""),
                        "abilities": person.get("abilities").cloned().unwrap_or(json!([])),
                    }))?;
                }
            }
        }

        let short_story = template == "short-story";
        let mut chapters = Vec::new();
        if selected(selection, "outline") {
            if let Some(outline) = draft.get("outline") {
                let allowed = selection
                    .get("chapterTitles")
                    .and_then(|item| item.as_array());
                if let Some(items) = outline.get("chapters").and_then(|item| item.as_array()) {
                    for chapter in items {
                        let title = text(chapter.get("title"), "");
                        if title.is_empty() {
                            continue;
                        }
                        if let Some(allowed) = allowed {
                            if !allowed
                                .iter()
                                .any(|item| item.as_str() == Some(title.as_str()))
                            {
                                continue;
                            }
                        }
                        chapters.push((title, text(chapter.get("synopsis"), "")));
                    }
                }
            }
        }
        if chapters.is_empty() {
            chapters.push((
                if short_story {
                    "正文".into()
                } else {
                    "第一章".into()
                },
                String::new(),
            ));
        }

        let mut parent_id = None;
        if !short_story {
            let volume_title = draft
                .get("outline")
                .and_then(|item| item.get("volumeTitle"))
                .and_then(|item| item.as_str())
                .unwrap_or("第一卷");
            let volume = self.create_outline_node(OutlineNodeInput {
                project_id: Some(project.id.clone()),
                title: Some(volume_title.to_string()),
                level: Some("volume".into()),
                order: Some(0),
                parent_id: Some(None),
                ..Default::default()
            })?;
            parent_id = Some(volume.id);
        }

        for (index, (title, synopsis)) in chapters.into_iter().enumerate() {
            let node = self.create_outline_node(OutlineNodeInput {
                project_id: Some(project.id.clone()),
                parent_id: Some(parent_id.clone()),
                title: Some(title),
                level: Some("chapter".into()),
                synopsis: Some(synopsis),
                order: Some((index + 1) as i64),
                ..Default::default()
            })?;
            let chapter_id = node.id.clone();
            let now = iso_now();
            let block_id = format!("blk_{chapter_id}");
            self.save_blocks(
                &project.id,
                &chapter_id,
                vec![ContentBlock {
                    id: block_id,
                    node_id: chapter_id.clone(),
                    block_type: "paragraph".into(),
                    content: json!("<p></p>"),
                    order: 0,
                    word_count: 0,
                    hash: String::new(),
                    mentioned_character_ids: Vec::new(),
                    created_at: now.clone(),
                    updated_at: now,
                }],
            )?;
        }

        Ok(json!({
            "projectId": project.id,
            "projectName": project_name,
        }))
    }
}

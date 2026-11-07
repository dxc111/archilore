//! Content-block file store. Paths are resolved by the caller (library / shell).

use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use thiserror::Error;
use time::OffsetDateTime;

#[derive(Debug, Error)]
pub enum BlockError {
    #[error("invalid project or chapter id")]
    InvalidId,
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentBlock {
    pub id: String,
    #[serde(default)]
    pub node_id: String,
    #[serde(rename = "type", default = "default_block_type")]
    pub block_type: String,
    #[serde(default)]
    pub content: Value,
    #[serde(default)]
    pub order: i64,
    #[serde(default)]
    pub word_count: i64,
    #[serde(default)]
    pub hash: String,
    #[serde(default)]
    pub mentioned_character_ids: Vec<String>,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

fn default_block_type() -> String {
    "paragraph".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveBlocksResult {
    pub success: bool,
    pub total_word_count: i64,
    pub hash: String,
}

pub fn project_blocks_dir(root: &Path, project_id: &str) -> PathBuf {
    root.join("projects").join(project_id).join("blocks")
}

pub fn node_blocks_path(root: &Path, project_id: &str, node_id: &str) -> PathBuf {
    project_blocks_dir(root, project_id).join(format!("{node_id}.json"))
}

pub fn load_blocks(
    root: &Path,
    project_id: &str,
    node_id: &str,
) -> Result<Vec<ContentBlock>, BlockError> {
    validate_ids(project_id, node_id)?;
    let path = node_blocks_path(root, project_id, node_id);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let raw = fs::read_to_string(&path)?;
    Ok(serde_json::from_str(&raw)?)
}

pub fn count_words(text: &str) -> i64 {
    let chinese = text
        .chars()
        .filter(|c| ('\u{4e00}'..='\u{9fff}').contains(c))
        .count() as i64;
    let without_cjk: String = text
        .chars()
        .map(|c| {
            if ('\u{4e00}'..='\u{9fff}').contains(&c) {
                ' '
            } else {
                c
            }
        })
        .collect();
    let words = without_cjk
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| !w.is_empty())
        .count() as i64;
    chinese + words
}

pub fn save_blocks(
    root: &Path,
    project_id: &str,
    node_id: &str,
    mut blocks: Vec<ContentBlock>,
) -> Result<SaveBlocksResult, BlockError> {
    validate_ids(project_id, node_id)?;
    let dir = project_blocks_dir(root, project_id);
    fs::create_dir_all(&dir)?;
    validate_ids(project_id, node_id)?;
    let path = node_blocks_path(root, project_id, node_id);

    let now = iso_now();
    let mut total_word_count = 0_i64;

    for (index, block) in blocks.iter_mut().enumerate() {
        let content_str = serde_json::to_string(&block.content).unwrap_or_default();
        let mut hasher = Sha256::new();
        hasher.update(content_str.as_bytes());
        let block_hash = hex16(hasher.finalize().as_slice());

        let text = prose_text(&block.content);
        let word_count = count_words(&text);
        total_word_count += word_count;

        if block.node_id.is_empty() {
            block.node_id = node_id.to_string();
        }
        if block.block_type.is_empty() {
            block.block_type = default_block_type();
        }
        if block.created_at.is_empty() {
            block.created_at = now.clone();
        }
        block.order = index as i64;
        block.word_count = word_count;
        block.hash = block_hash;
        block.updated_at = now.clone();
    }

    let all = serde_json::to_string_pretty(&blocks)?;
    let mut hasher = Sha256::new();
    hasher.update(all.as_bytes());
    let overall = hex16(hasher.finalize().as_slice());
    let temporary = path.with_extension(format!("{}.tmp", uuid::Uuid::new_v4()));
    let result = (|| -> std::io::Result<()> {
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)?;
        file.write_all(all.as_bytes())?;
        file.sync_all()?;
        fs::rename(&temporary, &path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result?;

    Ok(SaveBlocksResult {
        success: true,
        total_word_count,
        hash: overall,
    })
}

pub fn delete_node_blocks(
    root: &Path,
    project_id: &str,
    node_id: &str,
) -> Result<bool, BlockError> {
    validate_ids(project_id, node_id)?;
    let path = node_blocks_path(root, project_id, node_id);
    if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(true)
}

pub fn delete_project_blocks(root: &Path, project_id: &str) -> Result<bool, BlockError> {
    validate_ids(project_id, "unused")?;
    let dir = root.join("projects").join(project_id);
    if dir.exists() {
        fs::remove_dir_all(dir)?;
    }
    Ok(true)
}

fn validate_ids(project: &str, node: &str) -> Result<(), BlockError> {
    if [project, node].iter().all(|id| {
        !id.is_empty()
            && id
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
    }) {
        Ok(())
    } else {
        Err(BlockError::InvalidId)
    }
}

pub fn prose_text(content: &Value) -> String {
    let Some(raw) = content.as_str() else {
        if content["type"] == "text" {
            return content["text"].as_str().unwrap_or("").to_string();
        }
        if content["type"] == "hardBreak" {
            return "\n".into();
        }
        let mut text = content["content"]
            .as_array()
            .map(|children| children.iter().map(prose_text).collect::<String>())
            .unwrap_or_default();
        if matches!(
            content["type"].as_str(),
            Some("paragraph" | "heading" | "listItem")
        ) {
            text.push_str("\n\n");
        }
        return text;
    };
    use std::sync::LazyLock;
    static BREAKS: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"(?i)<br\s*/?>").expect("valid break pattern"));
    static PARAGRAPHS: LazyLock<regex::Regex> = LazyLock::new(|| {
        regex::Regex::new(r"(?i)</(?:p|div|h[1-6]|li)\s*>").expect("valid paragraph pattern")
    });
    static TAGS: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"</?[a-zA-Z][^>]*>").expect("valid tag pattern"));
    let lines = BREAKS.replace_all(raw, "\n");
    let lines = PARAGRAPHS.replace_all(&lines, "\n\n");
    let plain = TAGS.replace_all(&lines, "");
    decode_html_entities(&plain).trim().to_string()
}

pub fn decode_html_entities(text: &str) -> String {
    static ENTITIES: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| {
        regex::Regex::new(r"&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);")
            .expect("valid entity pattern")
    });
    ENTITIES
        .replace_all(text, |c: &regex::Captures<'_>| match &c[1] {
            "amp" => "&".into(),
            "lt" => "<".into(),
            "gt" => ">".into(),
            "quot" => "\"".into(),
            "apos" => "'".into(),
            "nbsp" => " ".into(),
            code => {
                let number = if let Some(hex) = code.strip_prefix("#x") {
                    u32::from_str_radix(hex, 16).ok()
                } else {
                    code[1..].parse().ok()
                };
                number
                    .and_then(char::from_u32)
                    .map(|ch| ch.to_string())
                    .unwrap_or_else(|| c[0].to_string())
            }
        })
        .to_string()
}

fn hex16(bytes: &[u8]) -> String {
    bytes.iter().take(8).map(|b| format!("{b:02x}")).collect()
}

pub fn iso_now() -> String {
    OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_| "1970-01-01T00:00:00Z".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn roundtrip_blocks() {
        let dir = tempdir().unwrap();
        let blocks = vec![ContentBlock {
            id: "b1".into(),
            node_id: "n1".into(),
            block_type: "paragraph".into(),
            content: Value::String("你好世界 hello".into()),
            order: 0,
            word_count: 0,
            hash: String::new(),
            mentioned_character_ids: Vec::new(),
            created_at: String::new(),
            updated_at: String::new(),
        }];
        let saved = save_blocks(dir.path(), "p1", "n1", blocks).unwrap();
        assert!(saved.success);
        assert!(saved.total_word_count >= 5);
        let loaded = load_blocks(dir.path(), "p1", "n1").unwrap();
        assert_eq!(loaded.len(), 1);
        assert_eq!(loaded[0].id, "b1");
    }
}

#[cfg(test)]
mod library_tests {
    use super::*;
    #[test]
    fn html_words_and_replacement_are_real_text_and_paths_stay_inside_library() {
        let dir = tempfile::tempdir().unwrap();
        let blocks = serde_json::from_value(
            serde_json::json!([{"id":"b","content":"<p>你好 hello</p><p>世界 &amp; 😀</p>"}]),
        )
        .unwrap();
        assert_eq!(
            save_blocks(dir.path(), "p", "n", blocks)
                .unwrap()
                .total_word_count,
            5
        );
        let next = serde_json::from_value(serde_json::json!([{"id":"b","content":"<p>新稿</p>"}]))
            .unwrap();
        save_blocks(dir.path(), "p", "n", next).unwrap();
        assert_eq!(
            load_blocks(dir.path(), "p", "n").unwrap()[0].content,
            "<p>新稿</p>"
        );
        assert_eq!(
            fs::read_dir(project_blocks_dir(dir.path(), "p"))
                .unwrap()
                .count(),
            1
        );
        assert!(save_blocks(dir.path(), "../escape", "n", vec![]).is_err());
        assert!(delete_node_blocks(dir.path(), "p", "../../outside").is_err());
    }
}

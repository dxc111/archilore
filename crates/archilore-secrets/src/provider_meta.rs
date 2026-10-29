//! Non-secret provider settings (default model, base URL) in app data JSON.
//! Opened/created on first read — not at process setup.

use crate::normalize_provider;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum MetaError {
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("json: {0}")]
    Json(#[from] serde_json::Error),
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderMeta {
    pub default_model: Option<String>,
    pub base_url: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct MetaFile {
    providers: HashMap<String, ProviderMeta>,
}

fn meta_path(data_root: &Path) -> PathBuf {
    data_root.join("provider-meta.json")
}
static META_LOCK: Mutex<()> = Mutex::new(());

fn load(data_root: &Path) -> Result<MetaFile, MetaError> {
    let path = meta_path(data_root);
    if !path.exists() {
        return Ok(MetaFile::default());
    }
    let raw = fs::read_to_string(path)?;
    Ok(serde_json::from_str(&raw)?)
}

fn save(data_root: &Path, file: &MetaFile) -> Result<(), MetaError> {
    fs::create_dir_all(data_root)?;
    let raw = serde_json::to_string_pretty(file)?;
    let temporary = data_root.join(format!("provider-meta.{}.tmp", std::process::id()));
    let mut output = fs::File::create(&temporary)?;
    output.write_all(raw.as_bytes())?;
    output.sync_all()?;
    fs::rename(temporary, meta_path(data_root))?;
    Ok(())
}

pub fn get_meta(data_root: &Path, provider: &str) -> Result<ProviderMeta, MetaError> {
    let file = load(data_root)?;
    Ok(file
        .providers
        .get(&normalize_provider(provider))
        .cloned()
        .unwrap_or_default())
}

pub fn set_default_model(
    data_root: &Path,
    provider: &str,
    model_id: &str,
) -> Result<(), MetaError> {
    let _guard = META_LOCK
        .lock()
        .map_err(|_| std::io::Error::other("模型设置锁不可用"))?;
    let mut file = load(data_root)?;
    let entry = file
        .providers
        .entry(normalize_provider(provider))
        .or_default();
    entry.default_model = Some(model_id.to_string());
    save(data_root, &file)
}

pub fn set_base_url(data_root: &Path, provider: &str, base_url: &str) -> Result<(), MetaError> {
    let _guard = META_LOCK
        .lock()
        .map_err(|_| std::io::Error::other("模型设置锁不可用"))?;
    let mut file = load(data_root)?;
    let entry = file
        .providers
        .entry(normalize_provider(provider))
        .or_default();
    let trimmed = base_url.trim();
    entry.base_url = if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    };
    save(data_root, &file)
}

pub const KNOWN_PROVIDERS: &[&str] = &[
    "openai",
    "anthropic",
    "google",
    "deepseek",
    "groq",
    "ollama",
    "zai-coding-cn",
    "zai",
    "openrouter",
    "custom",
];

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn updates_preserve_both_fields_and_invalid_json_is_not_overwritten() {
        let root = std::env::temp_dir().join(format!("archilore-meta-test-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        set_default_model(&root, "openai", "chosen-model").unwrap();
        set_base_url(&root, "openai", "https://api.example.test/v1").unwrap();
        assert_eq!(
            get_meta(&root, "openai").unwrap().default_model.as_deref(),
            Some("chosen-model")
        );
        assert_eq!(
            get_meta(&root, "openai").unwrap().base_url.as_deref(),
            Some("https://api.example.test/v1")
        );
        fs::write(meta_path(&root), "corrupt-data").unwrap();
        assert!(set_default_model(&root, "openai", "replacement").is_err());
        assert_eq!(
            fs::read_to_string(meta_path(&root)).unwrap(),
            "corrupt-data"
        );
        fs::remove_dir_all(root).unwrap();
    }
}

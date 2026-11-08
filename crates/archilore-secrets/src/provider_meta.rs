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
    /// 钥匙串里是否存了这家的密钥。只记有没有、不记内容：查看配置状态时不必读钥匙串，
    /// 也就不会弹出系统授权；真正发请求时才读。
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub has_key: Option<bool>,
    /// What the app has learned or the author has set about each model.
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub models: HashMap<String, ModelProfile>,
}

/// Per-model facts the budget needs and the vendor catalog may not know.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelProfile {
    /// Context window in tokens: set by the author, or learned from a vendor
    /// "context too long" error.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context_window: Option<u32>,
    /// Vendor tokens per locally estimated token, learned from reported usage.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub token_ratio: Option<f64>,
    /// `false` when the endpoint cannot call tools; the co-writer then
    /// assembles more material up front instead of fetching it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub supports_tools: Option<bool>,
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

pub fn set_key_saved(data_root: &Path, provider: &str, saved: bool) -> Result<(), MetaError> {
    let _guard = META_LOCK
        .lock()
        .map_err(|_| std::io::Error::other("模型设置锁不可用"))?;
    let mut file = load(data_root)?;
    file.providers
        .entry(normalize_provider(provider))
        .or_default()
        .has_key = Some(saved);
    save(data_root, &file)
}

pub fn get_model_profile(
    data_root: &Path,
    provider: &str,
    model_id: &str,
) -> Result<ModelProfile, MetaError> {
    Ok(get_meta(data_root, provider)?
        .models
        .get(model_id)
        .cloned()
        .unwrap_or_default())
}

/// Change one model's profile under the file lock.
pub fn update_model_profile(
    data_root: &Path,
    provider: &str,
    model_id: &str,
    change: impl FnOnce(&mut ModelProfile),
) -> Result<ModelProfile, MetaError> {
    let _guard = META_LOCK
        .lock()
        .map_err(|_| std::io::Error::other("模型设置锁不可用"))?;
    let mut file = load(data_root)?;
    let profile = file
        .providers
        .entry(normalize_provider(provider))
        .or_default()
        .models
        .entry(model_id.to_string())
        .or_default();
    let before = profile.clone();
    change(profile);
    let after = profile.clone();
    if after != before {
        save(data_root, &file)?;
    }
    Ok(after)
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

    #[test]
    fn model_profiles_keep_provider_fields() {
        let root =
            std::env::temp_dir().join(format!("archilore-meta-profile-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        set_default_model(&root, "ollama", "qwen").unwrap();
        update_model_profile(&root, "ollama", "qwen", |p| p.context_window = Some(6000)).unwrap();
        update_model_profile(&root, "ollama", "qwen", |p| p.token_ratio = Some(0.8)).unwrap();
        let profile = get_model_profile(&root, "ollama", "qwen").unwrap();
        assert_eq!(profile.context_window, Some(6000));
        assert_eq!(profile.token_ratio, Some(0.8));
        assert_eq!(
            get_meta(&root, "ollama").unwrap().default_model.as_deref(),
            Some("qwen")
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn key_presence_is_answered_from_metadata_without_the_keychain() {
        // 查看配置状态不读钥匙串：已记下有无的，直接按记录回答
        let root = std::env::temp_dir().join(format!("archilore-meta-key-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        set_default_model(&root, "openai", "gpt").unwrap();
        set_key_saved(&root, "openai", true).unwrap();
        set_key_saved(&root, "deepseek", false).unwrap();
        assert!(crate::key_configured(&root, "OpenAI").unwrap());
        assert!(!crate::key_configured(&root, "deepseek").unwrap());
        // 没有记录的也不去读钥匙串，直接当作未配置
        assert!(!crate::key_configured(&root, "groq").unwrap());
        assert_eq!(crate::cached_api_key("groq"), None);
        assert_eq!(
            get_meta(&root, "openai").unwrap().default_model.as_deref(),
            Some("gpt"),
            "other fields stay"
        );
        fs::remove_dir_all(root).unwrap();
    }
}

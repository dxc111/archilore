//! Provider clients. Each named vendor uses its own client; only `custom` is OpenAI-compatible.

mod providers;

use archilore_secrets::{get_api_key, normalize_provider};
use providers::{complete_with_provider, list_provider_models, verify_provider};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Instant;
use thiserror::Error;

pub use providers::completion_model;

pub fn redact_error(error: &str, key: &str) -> String {
    let text = if key.is_empty() {
        error.to_string()
    } else {
        error.replace(key, "[密钥已隐藏]")
    };
    let secrets = regex::Regex::new(
        r#"(?i)(?:sk-[a-z0-9_-]+|bearer\s+[a-z0-9_.-]+|[?&](?:key|api_key)=[^\s&"']+)"#,
    )
    .expect("valid redaction pattern");
    secrets
        .replace_all(&text, "[密钥已隐藏]")
        .chars()
        .take(1200)
        .collect()
}

pub fn model_limits(provider: &str, model: &str) -> (usize, usize) {
    let reference = format!(
        "{}/{model}",
        if provider == "google" {
            "google"
        } else {
            provider
        }
    );
    let spec = rig::catalog::Catalog::builtin()
        .resolve(&reference)
        .ok()
        .map(|r| r.spec);
    let window = spec.and_then(|s| s.context_window).unwrap_or(8192) as usize;
    let output = (window / 4)
        .clamp(1024, 4096)
        .min(spec.and_then(|s| s.max_output_tokens).unwrap_or(4096) as usize);
    (window.saturating_sub(output).min(32768), output)
}

#[derive(Debug, Error)]
pub enum ModelError {
    #[error("secrets: {0}")]
    Secrets(#[from] archilore_secrets::SecretError),
    #[error("{0}")]
    Message(String),
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestConnectionParams {
    pub provider: String,
    pub api_key: Option<String>,
    pub model_id: Option<String>,
    pub base_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestConnectionResult {
    pub success: bool,
    pub latency_ms: u64,
    pub message: String,
    pub endpoint: String,
}

pub fn default_base_url(provider: &str) -> String {
    match normalize_provider(provider).as_str() {
        "deepseek" => "https://api.deepseek.com".into(),
        "zai-coding-cn" => "https://open.bigmodel.cn/api/coding/paas/v4".into(),
        "zai" => "https://api.z.ai/api/paas/v4".into(),
        "openrouter" => "https://openrouter.ai/api/v1".into(),
        "google" => "https://generativelanguage.googleapis.com".into(),
        "anthropic" => "https://api.anthropic.com".into(),
        "ollama" => "http://localhost:11434".into(),
        "groq" => "https://api.groq.com/openai/v1".into(),
        "openai" => "https://api.openai.com/v1".into(),
        "custom" => String::new(),
        _ => String::new(),
    }
}

/// Ask that vendor's own client whether the saved credential is accepted.
pub async fn test_connection(
    params: TestConnectionParams,
) -> Result<TestConnectionResult, ModelError> {
    let norm = normalize_provider(&params.provider);
    let key = params
        .api_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .map(|key| Ok(Some(key)))
        .unwrap_or_else(|| get_api_key(&norm))?
        .unwrap_or_default();

    let base = params
        .base_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| default_base_url(&norm));

    if base.is_empty() {
        return Ok(TestConnectionResult {
            success: false,
            latency_ms: 0,
            message: if norm == "custom" {
                "自定义端点需要填写地址".into()
            } else {
                format!("不支持的模型厂商: {norm}")
            },
            endpoint: String::new(),
        });
    }
    if norm != "custom" && norm != "ollama" && key.is_empty() {
        return Ok(TestConnectionResult {
            success: false,
            latency_ms: 0,
            message: "未提供或未保存 API Key，请先输入密钥".into(),
            endpoint: base,
        });
    }

    let started = Instant::now();
    let checked = tokio::time::timeout(
        std::time::Duration::from_secs(30),
        verify_provider(&norm, &key, &base, params.model_id.as_deref()),
    )
    .await
    .unwrap_or_else(|_| Err(ModelError::Message("连接测试超时，请稍后重试".into())));
    let latency_ms = started.elapsed().as_millis() as u64;
    match checked {
        Ok(()) => Ok(TestConnectionResult {
            success: true,
            latency_ms,
            message: format!("连接成功（{latency_ms} ms）"),
            endpoint: base,
        }),
        Err(error) => Ok(TestConnectionResult {
            success: false,
            latency_ms,
            message: redact_error(&error.to_string(), &key),
            endpoint: base,
        }),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteModel {
    pub id: String,
    pub name: String,
    pub provider: String,
}

pub fn is_text_model(id: &str) -> bool {
    let id = id.to_lowercase();
    ![
        "embedding",
        "whisper",
        "tts",
        "dall-e",
        "moderation",
        "babbage",
        "davinci",
        "curie",
        "canary",
        "audio",
        "realtime",
        "image",
        "rerank",
        "imagen",
        "veo",
    ]
    .iter()
    .any(|keyword| id.contains(keyword))
}

/// List models from that vendor's own catalog.
pub async fn fetch_remote_models(
    provider: &str,
    api_key: Option<&str>,
    base_url: Option<&str>,
) -> Result<Vec<RemoteModel>, ModelError> {
    let norm = normalize_provider(provider);
    let key = api_key
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(str::to_string)
        .map(|key| Ok(Some(key)))
        .unwrap_or_else(|| get_api_key(&norm))?
        .unwrap_or_default();
    if norm != "custom" && norm != "ollama" && norm != "openrouter" && key.is_empty() {
        return Err(ModelError::Message(
            "未提供或未保存 API Key，请先输入密钥".into(),
        ));
    }
    let base = base_url
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| default_base_url(&norm));
    let listed = tokio::time::timeout(
        std::time::Duration::from_secs(15),
        list_provider_models(&norm, &key, &base),
    )
    .await
    .map_err(|_| ModelError::Message("获取模型列表超时，请稍后重试".into()))?
    .map_err(|e| ModelError::Message(redact_error(&e.to_string(), &key)))?;
    let mut seen = std::collections::HashSet::new();
    Ok(listed
        .into_iter()
        .filter(|(id, _)| is_text_model(id) && seen.insert(id.clone()))
        .map(|(id, name)| RemoteModel {
            id: id.trim_start_matches("models/").to_string(),
            name: name.trim_start_matches("models/").to_string(),
            provider: norm.clone(),
        })
        .collect())
}

/// One-shot draft. The author still confirms before anything is saved.
pub async fn chat_complete(
    provider: &str,
    base_url: &str,
    api_key: &str,
    model: &str,
    system: &str,
    user: &str,
) -> Result<String, ModelError> {
    complete_with_provider(provider, api_key, base_url, model, system, user).await
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatus {
    pub provider: String,
    pub has_key: bool,
    pub enabled: bool,
    pub default_model: Option<String>,
    pub base_url: Option<String>,
}

#[derive(Clone)]
pub struct ModelConfig {
    pub provider: String,
    pub model: String,
    pub key: String,
    pub base: String,
}

impl ModelConfig {
    pub async fn complete(&self, system: &str, prompt: &str) -> Result<String, String> {
        tokio::time::timeout(
            std::time::Duration::from_secs(60),
            chat_complete(
                &self.provider,
                &self.base,
                &self.key,
                &self.model,
                system,
                prompt,
            ),
        )
        .await
        .map_err(|_| "模型请求超时，请稍后重试".to_string())?
        .map_err(|e| redact_error(&e.to_string(), &self.key))
    }

    pub async fn json(&self, system: &str, prompt: &str) -> Result<Value, String> {
        parse_model_json(&self.complete(system, prompt).await?)
    }
}

pub fn parse_model_json(text: &str) -> Result<Value, String> {
    let start = text
        .find(['{', '['])
        .ok_or("模型没有返回有效的结构化草稿")?;
    let mut parser = serde_json::Deserializer::from_str(&text[start..]);
    Value::deserialize(&mut parser).map_err(|e| format!("草稿格式无效：{e}"))
}

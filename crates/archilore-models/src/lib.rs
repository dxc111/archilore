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

/// What a model can take, before any budget tier is applied.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ModelCaps {
    /// Context window in tokens.
    pub window: usize,
    /// Largest output the model accepts.
    pub max_output: usize,
    /// `true` when the window came from the vendor catalog or the author,
    /// not from the default.
    pub known: bool,
}

/// Window used when neither the author nor the catalog knows the model.
/// Ollama defaults small because its own default is small and it truncates
/// silently; we send this value as `num_ctx` so both sides agree.
pub fn default_window(provider: &str) -> usize {
    match normalize_provider(provider).as_str() {
        "ollama" => 8192,
        _ => 32768,
    }
}

pub fn model_caps(provider: &str, model: &str, window_override: Option<u32>) -> ModelCaps {
    let provider = normalize_provider(provider);
    let reference = format!("{provider}/{model}");
    let spec = rig::catalog::Catalog::builtin()
        .resolve(&reference)
        .ok()
        .map(|r| r.spec);
    let catalog_window = spec.and_then(|s| s.context_window).map(|w| w as usize);
    let window = window_override
        .map(|w| w as usize)
        .or(catalog_window)
        .unwrap_or_else(|| default_window(&provider))
        .max(2048);
    let max_output = spec
        .and_then(|s| s.max_output_tokens)
        .map(|w| w as usize)
        .unwrap_or(8192)
        .min(window / 2)
        .max(512);
    ModelCaps {
        window,
        max_output,
        known: window_override.is_some() || catalog_window.is_some(),
    }
}

/// Whether the catalog says the model reasons by default above the low level.
/// One-shot calls lower these to low effort: the reasoning tokens count against
/// the output budget and slow the reply without improving a JSON draft.
pub fn reasons_by_default(provider: &str, model: &str) -> bool {
    use rig::completion::options::Effort;
    let reference = format!("{}/{model}", normalize_provider(provider));
    rig::catalog::Catalog::builtin()
        .resolve(&reference)
        .ok()
        .and_then(|r| r.spec.reasoning.default_effort())
        .is_some_and(|effort| !matches!(effort, Effort::Minimal | Effort::Low))
}

/// Input and output budget for one-shot calls (authoring, summaries): the
/// standard tier, without the per-turn packet planning.
pub fn model_limits(provider: &str, model: &str) -> (usize, usize) {
    let caps = model_caps(provider, model, None);
    let output = (caps.window / 4).clamp(1024, 4096).min(caps.max_output);
    (
        (caps.window.saturating_sub(output) * 9 / 10).min(49152),
        output,
    )
}

/// Whether a vendor error means the request was longer than the model takes.
pub fn context_exceeded(error: &str) -> bool {
    let text = error.to_lowercase();
    [
        "context_length_exceeded",
        "maximum context length",
        "prompt is too long",
        "too many tokens",
        "context window",
        "input is too long",
        "exceeds the context",
        "reduce the length",
    ]
    .iter()
    .any(|p| text.contains(p))
}

/// The real context limit, when the vendor's error states it, e.g.
/// "maximum context length is 6000 tokens" or
/// "prompt is too long: 210000 tokens > 200000 maximum".
pub fn parse_context_limit(error: &str) -> Option<u32> {
    use std::sync::LazyLock;
    static PATTERNS: LazyLock<Vec<regex::Regex>> = LazyLock::new(|| {
        [
            r"(?i)maximum context length (?:is|of) (\d+)",
            r"(?i)context (?:window|length) (?:is|of) (\d+)",
            r"(?i)>\s*(\d+)\s*maximum",
            r"(?i)(?:limit|maximum) (?:is|of) (\d+) tokens",
            r"(?i)n_ctx[^0-9]*(\d+)",
        ]
        .iter()
        .map(|p| regex::Regex::new(p).expect("valid limit pattern"))
        .collect()
    });
    PATTERNS.iter().find_map(|pattern| {
        pattern
            .captures(error)
            .and_then(|c| c[1].parse::<u32>().ok())
            .filter(|limit| *limit >= 512)
    })
}

/// Tokens the vendor reported for a prompt we estimated, when the error says.
pub fn parse_prompt_tokens(error: &str) -> Option<u32> {
    use std::sync::LazyLock;
    static PATTERNS: LazyLock<Vec<regex::Regex>> = LazyLock::new(|| {
        [
            r"(?i)prompt is too long:\s*(\d+)\s*tokens",
            r"(?i)you requested (\d+) tokens",
            r"(?i)resulted in (\d+) tokens",
            r"(?i)your messages? resulted in (\d+)",
        ]
        .iter()
        .map(|p| regex::Regex::new(p).expect("valid usage pattern"))
        .collect()
    });
    PATTERNS.iter().find_map(|pattern| {
        pattern
            .captures(error)
            .and_then(|c| c[1].parse::<u32>().ok())
    })
}

#[cfg(test)]
mod limit_tests {
    use super::*;

    #[test]
    fn one_shot_calls_lower_default_reasoning() {
        assert!(reasons_by_default("openai", "gpt-6.1-sol"));
        assert!(!reasons_by_default("openai", "gpt-4o"));
        assert!(!reasons_by_default("custom", "unknown-model"));
    }

    #[test]
    fn vendor_limits_are_read_from_errors() {
        assert_eq!(
            parse_context_limit("This model's maximum context length is 6000 tokens. However, you requested 9000 tokens"),
            Some(6000)
        );
        assert_eq!(
            parse_prompt_tokens("This model's maximum context length is 6000 tokens. However, you requested 9000 tokens"),
            Some(9000)
        );
        assert_eq!(
            parse_context_limit("prompt is too long: 210000 tokens > 200000 maximum"),
            Some(200000)
        );
        assert_eq!(parse_context_limit("rate limited"), None);
        assert!(context_exceeded("Error: context_length_exceeded"));
        assert!(!context_exceeded("429 Too Many Requests"));
    }

    #[test]
    fn unknown_models_get_a_usable_default_and_overrides_win() {
        let custom = model_caps("custom", "fixture", None);
        assert_eq!(custom.window, 32768);
        assert!(!custom.known);
        assert_eq!(model_caps("ollama", "unknown-local", None).window, 8192);
        let set = model_caps("custom", "fixture", Some(128000));
        assert_eq!(set.window, 128000);
        assert!(set.known);
    }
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
    /// The timeout scales with the output budget (see providers), so a slow
    /// model writing a full draft is not cut off after a fixed minute.
    pub async fn complete(&self, system: &str, prompt: &str) -> Result<String, String> {
        chat_complete(
            &self.provider,
            &self.base,
            &self.key,
            &self.model,
            system,
            prompt,
        )
        .await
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

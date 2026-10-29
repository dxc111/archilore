//! One client per vendor. Only the custom endpoint speaks the OpenAI protocol.

use crate::ModelError;
use archilore_secrets::normalize_provider;
use rig::operation::Completion;
use rig::prelude::AgentBuilder;
use rig::providers::anthropic::{Anthropic, AnthropicConfig};
use rig::providers::gemini::{Gemini, GeminiConfig};
use rig::providers::ollama::{Ollama, OllamaConfig};
use rig::providers::openai::wire::{Dialect, DEEPSEEK, GROQ, OPENROUTER, ZAI};
use rig::providers::openai::{OpenAI, OpenAIConfig};
use rig::DynModel;

const OLLAMA_ROOT: &str = "http://localhost:11434";

enum Vendor {
    OpenAi(OpenAI),
    Anthropic(Anthropic),
    Gemini(Gemini),
    Ollama(Ollama),
}

pub fn completion_model(
    provider: &str,
    api_key: &str,
    base_url: &str,
    model_id: &str,
) -> Result<DynModel<Completion>, ModelError> {
    Ok(match vendor(provider, api_key, base_url)? {
        Vendor::OpenAi(client) if normalize_provider(provider) == "openai" => {
            client.responses(model_id).into()
        }
        Vendor::OpenAi(client) => client.chat(model_id).into(),
        Vendor::Anthropic(client) => client.completion(model_id).into(),
        Vendor::Gemini(client) => client.completion(model_id).into(),
        Vendor::Ollama(client) => client.native_completion(model_id).into(),
    })
}

pub async fn verify_provider(
    provider: &str,
    api_key: &str,
    base_url: &str,
    model_id: Option<&str>,
) -> Result<(), ModelError> {
    if let Some(id) = model_id.filter(|id| !id.trim().is_empty()) {
        let model = completion_model(provider, api_key, base_url, id)?;
        let reply = AgentBuilder::new(model)
            .provider_option(
                rig::providers::openai::extension::OpenAiOptions::default().store(false),
            )
            .max_tokens(512)
            .build()
            .prompt("Reply with OK.")
            .await
            .map_err(err)?;
        if reply.output().trim().is_empty() {
            return Err(ModelError::Message("模型未返回内容，请检查所选模型".into()));
        }
        return Ok(());
    }
    match vendor(provider, api_key, base_url)? {
        Vendor::OpenAi(client) => client.verify().await.map_err(err)?,
        Vendor::Anthropic(client) => client.verify().await.map_err(err)?,
        Vendor::Gemini(client) => client.verify().await.map_err(err)?,
        Vendor::Ollama(client) => {
            client.list_models().await.map_err(err)?;
        }
    }
    Ok(())
}

pub async fn list_provider_models(
    provider: &str,
    api_key: &str,
    base_url: &str,
) -> Result<Vec<(String, String)>, ModelError> {
    let listed = match vendor(provider, api_key, base_url)? {
        Vendor::OpenAi(client) => client.list_models().await.map_err(err)?,
        Vendor::Anthropic(client) => client.list_models().await.map_err(err)?,
        Vendor::Gemini(client) => client.list_models().await.map_err(err)?,
        Vendor::Ollama(client) => client.list_models().await.map_err(err)?,
    };
    Ok(listed
        .into_iter()
        .map(|info| {
            let name = info.name.unwrap_or_else(|| info.id.clone());
            (info.id, name)
        })
        .filter(|(id, _)| !id.is_empty())
        .collect())
}

pub async fn complete_with_provider(
    provider: &str,
    api_key: &str,
    base_url: &str,
    model_id: &str,
    system: &str,
    user: &str,
) -> Result<String, ModelError> {
    let model = completion_model(provider, api_key, base_url, model_id)?;
    let reply = AgentBuilder::new(model)
        .provider_option(rig::providers::openai::extension::OpenAiOptions::default().store(false))
        .preamble(system)
        .max_tokens(crate::model_limits(provider, model_id).1 as u64)
        .build()
        .prompt(user)
        .await
        .map_err(|error| ModelError::Message(error.to_string()))?;
    let text = reply.output().trim().to_string();
    if text.is_empty() {
        return Err(ModelError::Message("模型没有返回正文".into()));
    }
    Ok(text)
}

fn vendor(provider: &str, api_key: &str, base_url: &str) -> Result<Vendor, ModelError> {
    let provider = normalize_provider(provider);
    let base = base_url.trim().trim_end_matches('/');
    match provider.as_str() {
        "openai" => Ok(Vendor::OpenAi(dialect_client(
            &rig::providers::openai::wire::OPENAI,
            api_key,
            base,
        ))),
        "deepseek" => Ok(Vendor::OpenAi(dialect_client(&DEEPSEEK, api_key, base))),
        "groq" => Ok(Vendor::OpenAi(dialect_client(&GROQ, api_key, base))),
        "openrouter" => Ok(Vendor::OpenAi(dialect_client(&OPENROUTER, api_key, base))),
        "zai" | "zai-coding-cn" => Ok(Vendor::OpenAi(dialect_client(&ZAI, api_key, base))),
        "custom" => {
            if base.is_empty() {
                return Err(ModelError::Message("自定义端点需要填写地址".into()));
            }
            Ok(Vendor::OpenAi(
                OpenAIConfig::new(api_key).with_base_url(base).client(),
            ))
        }
        "anthropic" => {
            let mut config = AnthropicConfig::new(api_key);
            if !base.is_empty() && base != "https://api.anthropic.com" {
                config = config.with_base_url(base);
            }
            Ok(Vendor::Anthropic(config.client()))
        }
        "google" => {
            let mut config = GeminiConfig::new(api_key);
            if !base.is_empty() && base != "https://generativelanguage.googleapis.com" {
                config = config.with_base_url(base);
            }
            Ok(Vendor::Gemini(config.client()))
        }
        "ollama" => {
            let mut config = OllamaConfig::new().with_base_url(ollama_root(base));
            if !api_key.is_empty() {
                config = config.with_api_key(api_key);
            }
            Ok(Vendor::Ollama(config.client()))
        }
        other => Err(ModelError::Message(format!("不支持的模型厂商: {other}"))),
    }
}

fn dialect_client(dialect: &Dialect, api_key: &str, base: &str) -> OpenAI {
    let mut config = OpenAIConfig::with_key(dialect, api_key);
    if !base.is_empty() && base != config.base_url.trim_end_matches('/') {
        config = config.with_base_url(base);
    }
    config.client()
}

fn ollama_root(base: &str) -> String {
    let trimmed = base.trim().trim_end_matches('/');
    let root = trimmed.strip_suffix("/v1").unwrap_or(trimmed);
    if root.is_empty() {
        OLLAMA_ROOT.into()
    } else {
        root.to_string()
    }
}

fn err(error: impl std::fmt::Display) -> ModelError {
    ModelError::Message(error.to_string())
}

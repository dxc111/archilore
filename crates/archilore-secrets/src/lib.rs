//! BYOK secrets. Built on first use; desktop uses the OS credential store.

mod provider_meta;

pub use provider_meta::*;

use keyring::Entry;
use thiserror::Error;

const SERVICE: &str = "com.archilore.app";

#[derive(Debug, Error)]
pub enum SecretError {
    #[error("keyring: {0}")]
    Keyring(#[from] keyring::Error),
}

fn account(provider: &str) -> String {
    format!("byok:{}", normalize_provider(provider))
}

pub fn normalize_provider(provider: &str) -> String {
    let p = provider.trim().to_lowercase();
    match p.as_str() {
        "zhipu" | "zhipu-coding" | "glm" | "glm-coding" | "zai-coding" => "zai-coding-cn".into(),
        "z.ai" => "zai".into(),
        "openai-compatible" | "oneapi" | "newapi" => "custom".into(),
        other => other.into(),
    }
}

pub fn save_api_key(provider: &str, api_key: &str) -> Result<(), SecretError> {
    let entry = Entry::new(SERVICE, &account(provider))?;
    entry.set_password(api_key)?;
    Ok(())
}

pub fn get_api_key(provider: &str) -> Result<Option<String>, SecretError> {
    let norm = normalize_provider(provider);
    let candidates = if norm == "zai-coding-cn" {
        vec![
            "zai-coding-cn".to_string(),
            "zhipu".to_string(),
            "zhipu-coding".to_string(),
            "zai".to_string(),
        ]
    } else {
        vec![norm]
    };
    for p in candidates {
        let entry = Entry::new(SERVICE, &account(&p))?;
        match entry.get_password() {
            Ok(pw) if !pw.is_empty() => return Ok(Some(pw)),
            Ok(_) | Err(keyring::Error::NoEntry) => continue,
            Err(e) => return Err(e.into()),
        }
    }
    Ok(None)
}

pub fn delete_api_key(provider: &str) -> Result<(), SecretError> {
    let entry = Entry::new(SERVICE, &account(provider))?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.into()),
    }
}

pub fn has_api_key(provider: &str) -> Result<bool, SecretError> {
    Ok(get_api_key(provider)?.is_some())
}

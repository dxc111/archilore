//! BYOK secrets. Built on first use; desktop uses the OS credential store.

mod provider_meta;

pub use provider_meta::*;

use keyring::Entry;
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use thiserror::Error;

const SERVICE: &str = "com.archilore.app";

#[derive(Debug, Error)]
pub enum SecretError {
    #[error("keyring: {0}")]
    Keyring(#[from] keyring::Error),
    #[error("{0}")]
    Meta(#[from] MetaError),
}

fn account(provider: &str) -> String {
    format!("byok:{}", normalize_provider(provider))
}

/// Provider ids are the fixed ids the UI offers; only case and spaces are normalized.
pub fn normalize_provider(provider: &str) -> String {
    provider.trim().to_lowercase()
}

/// 本进程读过的钥匙串结果。每次读取都可能让 macOS 弹出钥匙串授权，
/// 所以每个厂商每次启动最多读一次；保存、删除时同步更新。读取失败（如作者拒绝授权）不缓存。
static CACHE: LazyLock<Mutex<HashMap<String, Option<String>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn remember(provider: &str, value: Option<String>) {
    if let Ok(mut cache) = CACHE.lock() {
        cache.insert(account(provider), value);
    }
}

pub fn save_api_key(provider: &str, api_key: &str) -> Result<(), SecretError> {
    let entry = Entry::new(SERVICE, &account(provider))?;
    entry.set_password(api_key)?;
    remember(provider, (!api_key.is_empty()).then(|| api_key.to_string()));
    Ok(())
}

pub fn get_api_key(provider: &str) -> Result<Option<String>, SecretError> {
    if let Some(hit) = CACHE.lock().ok().and_then(|c| c.get(&account(provider)).cloned()) {
        return Ok(hit);
    }
    let entry = Entry::new(SERVICE, &account(provider))?;
    let value = match entry.get_password() {
        Ok(pw) if !pw.is_empty() => Some(pw),
        Ok(_) | Err(keyring::Error::NoEntry) => None,
        Err(e) => return Err(e.into()),
    };
    remember(provider, value.clone());
    Ok(value)
}

pub fn delete_api_key(provider: &str) -> Result<(), SecretError> {
    let entry = Entry::new(SERVICE, &account(provider))?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => {
            remember(provider, None);
            Ok(())
        }
        Err(e) => Err(e.into()),
    }
}

pub fn has_api_key(provider: &str) -> Result<bool, SecretError> {
    Ok(get_api_key(provider)?.is_some())
}

/// 设置页显示“已配置/未配置”用：按 provider-meta 里记下的有无判断，不读钥匙串。
/// 还没记过的（这台机器上第一次查看）读一次钥匙串并记下。
pub fn key_configured(data_root: &std::path::Path, provider: &str) -> Result<bool, SecretError> {
    if let Some(saved) = get_meta(data_root, provider)?.has_key {
        return Ok(saved);
    }
    let saved = has_api_key(provider)?;
    set_key_saved(data_root, provider, saved)?;
    Ok(saved)
}

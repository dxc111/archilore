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

/// Provider ids are the fixed ids the UI offers; only case and spaces are normalized.
pub fn normalize_provider(provider: &str) -> String {
    provider.trim().to_lowercase()
}

pub fn save_api_key(provider: &str, api_key: &str) -> Result<(), SecretError> {
    let entry = Entry::new(SERVICE, &account(provider))?;
    entry.set_password(api_key)?;
    Ok(())
}

pub fn get_api_key(provider: &str) -> Result<Option<String>, SecretError> {
    let entry = Entry::new(SERVICE, &account(provider))?;
    match entry.get_password() {
        Ok(pw) if !pw.is_empty() => Ok(Some(pw)),
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.into()),
    }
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

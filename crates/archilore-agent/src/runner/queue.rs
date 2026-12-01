//! Background task coordination: cancellation tokens and stale-prose checks.

use archilore_library::Library;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex, OnceLock,
};

fn active_jobs() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    static MAP: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn prose_hash(text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    format!("{:x}", hasher.finalize())
}

pub fn is_prose_unchanged(lib: &Library, project_id: &str, node_id: &str, hash: &str) -> bool {
    lib.chapter_prose(project_id, node_id)
        .map(|text| prose_hash(&text) == hash)
        .unwrap_or(false)
}

pub fn try_start(key: &str) -> Result<Option<Arc<AtomicBool>>, String> {
    let mut map = active_jobs()
        .lock()
        .map_err(|_| "后台任务状态锁不可用".to_string())?;
    if map.contains_key(key) {
        return Ok(None);
    }
    let cancel = Arc::new(AtomicBool::new(false));
    map.insert(key.to_string(), cancel.clone());
    Ok(Some(cancel))
}

pub fn cancel(key: &str) -> Result<bool, String> {
    let map = active_jobs()
        .lock()
        .map_err(|_| "后台任务状态锁不可用".to_string())?;
    if let Some(flag) = map.get(key) {
        flag.store(true, Ordering::SeqCst);
        return Ok(true);
    }
    Ok(false)
}

pub fn finish(key: &str) {
    if let Ok(mut map) = active_jobs().lock() {
        map.remove(key);
    }
}

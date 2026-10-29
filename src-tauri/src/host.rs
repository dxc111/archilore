use archilore_library::Library;
use std::path::PathBuf;
use std::sync::{Arc, OnceLock};
use tauri::{AppHandle, Manager};

static LIBRARY: OnceLock<Arc<Library>> = OnceLock::new();
static DATA_ROOT: OnceLock<PathBuf> = OnceLock::new();

pub fn data_root(app: &AppHandle) -> Result<&'static PathBuf, String> {
    if let Some(root) = DATA_ROOT.get() {
        return Ok(root);
    }
    // Explicit data root for isolated desktop acceptance; normal launches use app_data_dir.
    let data_dir = match std::env::var_os("ARCHILORE_DATA_DIR") {
        Some(path) => PathBuf::from(path),
        None => app
            .path()
            .app_data_dir()
            .map_err(|e| format!("app data dir: {e}"))?,
    };
    std::fs::create_dir_all(&data_dir).map_err(|e| e.to_string())?;
    let _ = DATA_ROOT.set(data_dir);
    DATA_ROOT
        .get()
        .ok_or_else(|| "data root init raced".to_string())
}

/// First workspace/project/outline/content command opens the library.
pub fn library(app: &AppHandle) -> Result<&'static Arc<Library>, String> {
    if let Some(lib) = LIBRARY.get() {
        return Ok(lib);
    }
    let root = data_root(app)?.clone();
    let db_path = root.join("data").join("archilore.db");
    let lib = Library::open(&db_path, root).map_err(|e| e.to_string())?;
    let _ = LIBRARY.set(Arc::new(lib));
    LIBRARY
        .get()
        .ok_or_else(|| "library init raced".to_string())
}

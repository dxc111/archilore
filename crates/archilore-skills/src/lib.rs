//! Writing technique packs (写作技法, AI_DESIGN.md §11). A pack is a folder
//! with `SKILL.md` (YAML front matter `name` and `description`, then the
//! instructions) and optional Markdown or text references. Packs are text
//! for the model to read: scripts and other executable content are never
//! imported, sizes are capped, and paths cannot leave the pack folder.

use serde::Serialize;
use std::fs;
use std::path::{Component, Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum SkillError {
    #[error("io: {0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Invalid(String),
}

pub type Result<T> = std::result::Result<T, SkillError>;

const SKILL_MAX: u64 = 64 * 1024;
const FILE_MAX: u64 = 128 * 1024;
const PACK_MAX: u64 = 512 * 1024;
const TEXT_EXTENSIONS: &[&str] = &["md", "markdown", "txt"];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Skill {
    pub name: String,
    pub description: String,
    /// The instructions after the front matter.
    pub body: String,
    /// Reference files, relative to the pack folder.
    pub files: Vec<String>,
    pub builtin: bool,
}

/// What an import left out, so the author can see it.
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub skill: Option<Skill>,
    pub ignored: Vec<String>,
}

const BUILTIN: &[&str] = &[
    include_str!("../builtin/去套话/SKILL.md"),
    include_str!("../builtin/开篇三章/SKILL.md"),
    include_str!("../builtin/伏笔回收/SKILL.md"),
    include_str!("../builtin/人物起名/SKILL.md"),
];

const BUILTIN_JOBS: &[&str] = &[
    include_str!("../builtin/jobs/chat/SKILL.md"),
    include_str!("../builtin/jobs/draft/SKILL.md"),
    include_str!("../builtin/jobs/rewrite/SKILL.md"),
    include_str!("../builtin/jobs/plan/SKILL.md"),
    include_str!("../builtin/jobs/expand/SKILL.md"),
    include_str!("../builtin/jobs/brainstorm/SKILL.md"),
    include_str!("../builtin/jobs/ask/SKILL.md"),
    include_str!("../builtin/jobs/check/SKILL.md"),
    include_str!("../builtin/jobs/read/SKILL.md"),
    include_str!("../builtin/jobs/distill/SKILL.md"),
    include_str!("../builtin/jobs/reconcile/SKILL.md"),
];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct JobPrompt {
    pub id: String,
    pub description: String,
    pub body: String,
    pub builtin_body: String,
    pub overridden: bool,
}

fn valid_name(name: &str) -> bool {
    let count = name.chars().count();
    (1..=40).contains(&count)
        && name.chars().all(|c| {
            c.is_alphanumeric() || c == '-' || c == '_' || ('\u{4e00}'..='\u{9fff}').contains(&c)
        })
}

fn unquote(value: &str) -> String {
    let v = value.trim();
    let v = v
        .strip_prefix('"')
        .and_then(|x| x.strip_suffix('"'))
        .or_else(|| v.strip_prefix('\'').and_then(|x| x.strip_suffix('\'')))
        .unwrap_or(v);
    v.trim().to_string()
}

/// Parse `SKILL.md`: front matter between `---` lines, then the body.
pub fn parse(raw: &str, builtin: bool) -> Result<Skill> {
    let raw = raw.trim_start_matches('\u{feff}');
    let rest = raw
        .strip_prefix("---")
        .ok_or_else(|| SkillError::Invalid("SKILL.md 缺少开头的 --- 信息块".into()))?;
    let end = rest
        .find("\n---")
        .ok_or_else(|| SkillError::Invalid("SKILL.md 的信息块没有结束的 ---".into()))?;
    let (front, body) = rest.split_at(end);
    let body = body.trim_start_matches("\n---").trim().to_string();
    let mut name = String::new();
    let mut description = String::new();
    for line in front.lines() {
        if let Some((key, value)) = line.split_once(':') {
            match key.trim() {
                "name" => name = unquote(value),
                "description" => description = unquote(value),
                _ => {}
            }
        }
    }
    if !valid_name(&name) {
        return Err(SkillError::Invalid(
            "技法名只能用文字、数字、- 和 _，最多 40 个字".into(),
        ));
    }
    if description.is_empty() {
        return Err(SkillError::Invalid(
            "SKILL.md 需要 description，说明什么时候用".into(),
        ));
    }
    if body.is_empty() {
        return Err(SkillError::Invalid("SKILL.md 没有写具体的做法".into()));
    }
    Ok(Skill {
        name,
        description,
        body,
        files: Vec::new(),
        builtin,
    })
}

fn root(data_root: &Path) -> PathBuf {
    data_root.join("skills")
}

fn is_text(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| TEXT_EXTENSIONS.contains(&e.to_lowercase().as_str()))
}

/// Text files under `dir`, relative, sorted; everything else is reported.
fn walk(dir: &Path, base: &Path, files: &mut Vec<String>, ignored: &mut Vec<String>) -> Result<()> {
    let mut entries: Vec<_> = fs::read_dir(dir)?.collect::<std::result::Result<_, _>>()?;
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let path = entry.path();
        let rel = path
            .strip_prefix(base)
            .map(|p| p.to_string_lossy().replace('\\', "/"))
            .unwrap_or_default();
        let kind = entry.file_type()?;
        if kind.is_symlink() {
            ignored.push(format!("{rel}（链接）"));
        } else if kind.is_dir() {
            if matches!(
                entry.file_name().to_str(),
                Some("scripts" | "bin" | "node_modules")
            ) || rel.starts_with('.')
            {
                ignored.push(format!("{rel}/（不导入可执行内容）"));
            } else {
                walk(&path, base, files, ignored)?;
            }
        } else if rel == "SKILL.md" {
            continue;
        } else if !is_text(&path) {
            ignored.push(format!("{rel}（只导入 Markdown 和文本）"));
        } else if entry.metadata()?.len() > FILE_MAX {
            ignored.push(format!("{rel}（超过 128 KB）"));
        } else {
            files.push(rel);
        }
    }
    Ok(())
}

fn load_dir(dir: &Path) -> Result<(Skill, Vec<String>)> {
    let skill_md = dir.join("SKILL.md");
    if !skill_md.is_file() {
        return Err(SkillError::Invalid("文件夹里没有 SKILL.md".into()));
    }
    if fs::metadata(&skill_md)?.len() > SKILL_MAX {
        return Err(SkillError::Invalid("SKILL.md 超过 64 KB".into()));
    }
    let mut skill = parse(&fs::read_to_string(&skill_md)?, false)?;
    let mut files = Vec::new();
    let mut ignored = Vec::new();
    walk(dir, dir, &mut files, &mut ignored)?;
    let mut total = fs::metadata(&skill_md)?.len();
    files.retain(|f| {
        let size = fs::metadata(dir.join(f))
            .map(|m| m.len())
            .unwrap_or(u64::MAX);
        if total + size > PACK_MAX {
            ignored.push(format!("{f}（整包超过 512 KB）"));
            false
        } else {
            total += size;
            true
        }
    });
    skill.files = files;
    Ok((skill, ignored))
}

/// Built-in packs and the ones the author imported. An imported pack with a
/// built-in's name replaces it.
pub fn list(data_root: &Path) -> Vec<Skill> {
    let mut out: Vec<Skill> = BUILTIN
        .iter()
        .filter_map(|raw| parse(raw, true).ok())
        .collect();
    if let Ok(entries) = fs::read_dir(root(data_root)) {
        let mut dirs: Vec<_> = entries.flatten().filter(|e| e.path().is_dir()).collect();
        dirs.sort_by_key(|e| e.file_name());
        for entry in dirs {
            if let Ok((skill, _)) = load_dir(&entry.path()) {
                out.retain(|s| s.name != skill.name);
                out.push(skill);
            }
        }
    }
    out
}

pub fn get(data_root: &Path, name: &str) -> Option<Skill> {
    list(data_root).into_iter().find(|s| s.name == name)
}

/// Copy a pack from a folder the author chose into the app's skills folder.
pub fn install(data_root: &Path, source: &Path) -> Result<ImportReport> {
    let (skill, ignored) = load_dir(source)?;
    let target = root(data_root).join(&skill.name);
    if target.exists() {
        fs::remove_dir_all(&target)?;
    }
    fs::create_dir_all(&target)?;
    fs::copy(source.join("SKILL.md"), target.join("SKILL.md"))?;
    for file in &skill.files {
        let to = target.join(file);
        if let Some(parent) = to.parent() {
            fs::create_dir_all(parent)?;
        }
        fs::copy(source.join(file), to)?;
    }
    Ok(ImportReport {
        skill: Some(skill),
        ignored,
    })
}

pub fn remove(data_root: &Path, name: &str) -> Result<bool> {
    if !valid_name(name) {
        return Ok(false);
    }
    let target = root(data_root).join(name);
    if target.is_dir() {
        fs::remove_dir_all(target)?;
        return Ok(true);
    }
    Ok(false)
}

/// Read one reference file of a pack; `path` cannot leave the pack.
pub fn read_file(data_root: &Path, name: &str, path: &str) -> Result<String> {
    let skill = get(data_root, name)
        .ok_or_else(|| SkillError::Invalid(format!("没有名为「{name}」的写作技法")))?;
    let relative = Path::new(path);
    if relative
        .components()
        .any(|c| !matches!(c, Component::Normal(_)))
        || !skill.files.iter().any(|f| f == path)
    {
        return Err(SkillError::Invalid(format!("「{name}」里没有 {path}")));
    }
    Ok(fs::read_to_string(
        root(data_root).join(name).join(relative),
    )?)
}

fn valid_scope(scope: &str) -> bool {
    let count = scope.chars().count();
    (1..=80).contains(&count)
        && scope
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn job_override_path(data_root: &Path, scope_key: &str, id: &str) -> Result<PathBuf> {
    if !valid_scope(scope_key) || !valid_name(id) {
        return Err(SkillError::Invalid("任务说明路径无效".into()));
    }
    Ok(data_root
        .join("job-prompts")
        .join(scope_key)
        .join(id)
        .join("SKILL.md"))
}

pub fn builtin_job(id: &str) -> Option<Skill> {
    BUILTIN_JOBS
        .iter()
        .filter_map(|raw| parse(raw, true).ok())
        .find(|s| s.name == id)
}

pub fn list_jobs(data_root: &Path, scope_key: Option<&str>) -> Vec<JobPrompt> {
    BUILTIN_JOBS
        .iter()
        .filter_map(|raw| parse(raw, true).ok())
        .map(|base| {
            let mut overridden = false;
            let mut body = base.body.clone();
            if let Some(scope) = scope_key.filter(|s| valid_scope(s)) {
                if let Ok(path) = job_override_path(data_root, scope, &base.name) {
                    if let Ok(meta) = fs::metadata(&path) {
                        if meta.len() <= SKILL_MAX {
                            if let Ok(raw) = fs::read_to_string(&path) {
                                if let Ok(parsed) = parse(&raw, false) {
                                    if !parsed.body.trim().is_empty() {
                                        body = parsed.body;
                                        overridden = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }
            JobPrompt {
                id: base.name,
                description: base.description,
                body,
                builtin_body: base.body,
                overridden,
            }
        })
        .collect()
}

pub fn get_job(data_root: &Path, scope_key: Option<&str>, id: &str) -> Option<JobPrompt> {
    list_jobs(data_root, scope_key)
        .into_iter()
        .find(|j| j.id == id)
}

pub fn save_job_override(
    data_root: &Path,
    scope_key: &str,
    id: &str,
    body: &str,
) -> Result<JobPrompt> {
    let base = builtin_job(id)
        .ok_or_else(|| SkillError::Invalid(format!("没有名为「{id}」的任务说明")))?;
    let trimmed = body.trim();
    if trimmed.is_empty() {
        return Err(SkillError::Invalid("任务说明不能为空".into()));
    }
    let content = format!(
        "---\nname: {}\ndescription: \"{}\"\n---\n\n{}\n",
        base.name,
        base.description.replace('"', "\\\""),
        trimmed
    );
    if content.len() as u64 > SKILL_MAX {
        return Err(SkillError::Invalid("任务说明超过 64 KB".into()));
    }
    let path = job_override_path(data_root, scope_key, id)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(&path, content)?;
    Ok(JobPrompt {
        id: base.name,
        description: base.description,
        body: trimmed.to_string(),
        builtin_body: base.body,
        overridden: true,
    })
}

pub fn reset_job_override(data_root: &Path, scope_key: &str, id: &str) -> Result<bool> {
    let path = job_override_path(data_root, scope_key, id)?;
    if path.is_file() {
        fs::remove_file(&path)?;
        return Ok(true);
    }
    Ok(false)
}

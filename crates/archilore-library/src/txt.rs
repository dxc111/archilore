//! TXT import: decode, split volumes and chapters, then write the library.

use crate::{iso_now, Library, OutlineNodeInput, Project, ProjectInput, Result};
use archilore_blocks::{count_words, ContentBlock};
use encoding_rs::GBK;
use regex::Regex;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::Path;

struct ChapterDraft {
    title: String,
    content: String,
}

struct VolumeDraft {
    title: String,
    chapters: Vec<ChapterDraft>,
}

pub fn analyze_txt_file(path: &str) -> Result<Value> {
    let file_path = Path::new(path);
    let bytes = fs::read(file_path)?;
    let meta = fs::metadata(file_path)?;
    let (text, encoding) = decode_text(&bytes);
    let file_name = file_path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("未命名导入作品.txt");
    let suggested = strip_ext(file_name);
    let (preamble, volumes) = split_manuscript(&text);
    let mut total_words = 0i64;
    let mut total_chapters = 0i64;
    let mut volume_json = Vec::new();
    let mut sample = String::new();
    for volume in &volumes {
        let mut chapter_json = Vec::new();
        let mut volume_words = 0i64;
        for chapter in &volume.chapters {
            let words = count_words(&chapter.content);
            volume_words += words;
            total_words += words;
            total_chapters += 1;
            if sample.len() < 80_000 {
                sample.push_str(&chapter.content);
                sample.push('\n');
            }
            let snippet: String = chapter.content.chars().take(80).collect();
            chapter_json.push(json!({
                "title": chapter.title,
                "content": chapter.content,
                "wordCount": words,
                "previewSnippet": snippet,
            }));
        }
        volume_json.push(json!({
            "title": volume.title,
            "chapters": chapter_json,
            "wordCount": volume_words,
        }));
    }
    Ok(json!({
        "filePath": path,
        "fileName": file_name,
        "detectedEncoding": encoding,
        "fileSizeBytes": meta.len(),
        "suggestedTitle": suggested,
        "preamble": preamble,
        "totalWordCount": total_words,
        "totalChapters": total_chapters,
        "totalVolumes": volumes.len(),
        "volumes": volume_json,
        "candidates": extract_candidates(&sample),
    }))
}

fn strip_ext(file_name: &str) -> String {
    let lower = file_name.to_ascii_lowercase();
    let stem = if lower.ends_with(".markdown") {
        &file_name[..file_name.len() - 9]
    } else if lower.ends_with(".text") {
        &file_name[..file_name.len() - 5]
    } else if lower.ends_with(".md") {
        &file_name[..file_name.len() - 3]
    } else if lower.ends_with(".txt") {
        &file_name[..file_name.len() - 4]
    } else {
        file_name
    };
    let stem = stem.trim();
    if stem.is_empty() {
        "未命名导入作品".into()
    } else {
        stem.to_string()
    }
}

fn decode_text(bytes: &[u8]) -> (String, &'static str) {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return (
            String::from_utf8_lossy(&bytes[3..]).into_owned(),
            "UTF-8 (BOM)",
        );
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        let units: Vec<u16> = bytes[2..]
            .chunks(2)
            .filter_map(|chunk| {
                chunk
                    .get(1)
                    .map(|high| u16::from_le_bytes([chunk[0], *high]))
            })
            .collect();
        return (String::from_utf16_lossy(&units), "UTF-16LE");
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        let units: Vec<u16> = bytes[2..]
            .chunks(2)
            .filter_map(|chunk| chunk.get(1).map(|low| u16::from_be_bytes([chunk[0], *low])))
            .collect();
        return (String::from_utf16_lossy(&units), "UTF-16BE");
    }
    match std::str::from_utf8(bytes) {
        Ok(text) => (text.to_string(), "UTF-8"),
        Err(_) => {
            let (cow, _, _) = GBK.decode(bytes);
            (cow.into_owned(), "GBK / GB18030")
        }
    }
}

fn split_manuscript(text: &str) -> (String, Vec<VolumeDraft>) {
    let volume_re = Regex::new(
        r"(?i)^\s*(第[一二三四五六七八九十百千万0-9]+卷|Volume\s*\d+|卷[一二三四五六七八九十百千万0-9]+)\s*[:：\s]*(.*)$",
    )
    .expect("volume regex");
    let chapter_re = Regex::new(
        r"(?i)^\s*(第[一二三四五六七八九十百千万0-9]+[章节回篇话幕折]|Chapter\s*\d+|[0-9]+[、. ]|楔子|引子|序章|序言|尾声|后记|番外(\s*[0-9一二三四五六七八九十]+)?)\s*[:：\s]*(.*)$",
    )
    .expect("chapter regex");

    let mut preamble = Vec::new();
    let mut volumes: Vec<VolumeDraft> = Vec::new();
    let mut current_chapter: Option<ChapterDraft> = None;
    let mut seen_heading = false;

    for raw in text.lines() {
        let line = raw.trim();
        if line.chars().count() <= 50 {
            if let Some(caps) = volume_re.captures(line) {
                push_chapter(&mut volumes, &mut current_chapter);
                let head = caps.get(1).map(|m| m.as_str().trim()).unwrap_or("分卷");
                let rest = caps.get(2).map(|m| m.as_str().trim()).unwrap_or("");
                let title = if rest.is_empty() {
                    head.to_string()
                } else {
                    format!("{head} {rest}")
                };
                volumes.push(VolumeDraft {
                    title,
                    chapters: Vec::new(),
                });
                seen_heading = true;
                continue;
            }
            if let Some(caps) = chapter_re.captures(line) {
                push_chapter(&mut volumes, &mut current_chapter);
                if volumes.is_empty() {
                    volumes.push(VolumeDraft {
                        title: "正文".into(),
                        chapters: Vec::new(),
                    });
                }
                let head = caps.get(1).map(|m| m.as_str().trim()).unwrap_or("章节");
                let rest = caps.get(3).map(|m| m.as_str().trim()).unwrap_or("");
                let title = if rest.is_empty() {
                    head.to_string()
                } else {
                    format!("{head} {rest}")
                };
                current_chapter = Some(ChapterDraft {
                    title,
                    content: String::new(),
                });
                seen_heading = true;
                continue;
            }
        }
        if let Some(chapter) = current_chapter.as_mut() {
            chapter.content.push_str(raw);
            chapter.content.push('\n');
        } else if !seen_heading {
            preamble.push(raw);
        }
    }
    push_chapter(&mut volumes, &mut current_chapter);

    if volumes.is_empty() || volumes.iter().all(|volume| volume.chapters.is_empty()) {
        volumes = vec![VolumeDraft {
            title: "正文".into(),
            chapters: vec![ChapterDraft {
                title: "开篇".into(),
                content: text.to_string(),
            }],
        }];
    }
    let preamble = preamble
        .into_iter()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("\n");
    (preamble, volumes)
}

fn push_chapter(volumes: &mut Vec<VolumeDraft>, chapter: &mut Option<ChapterDraft>) {
    if let Some(chapter) = chapter.take() {
        if volumes.is_empty() {
            volumes.push(VolumeDraft {
                title: "正文".into(),
                chapters: Vec::new(),
            });
        }
        if let Some(volume) = volumes.last_mut() {
            volume.chapters.push(chapter);
        }
    }
}

pub(crate) fn extract_candidates(sample: &str) -> Vec<Value> {
    let speaker =
        Regex::new(r"([\u4e00-\u9fa5]{2,4})(?:说道|问道|笑道|冷声道|低声道|沉声道|喊道|答道|叹道)")
            .expect("speaker");
    // A place suffix alone also matches ordinary prose, e.g. “别让镇上的人看见我”.
    let place = Regex::new(
        r"(?:在|从|到|往|向|离开|位于)([\u4e00-\u9fa5]{1,7}?(?:城|山|谷|府|宫|镇|村|寺|观|楼|阁|林|海|渊|界|原|关))",
    ).expect("place");
    let hook =
        Regex::new(r"[^。！？\n]{0,12}(?:秘密|真相|没人知道|日后|终有一日)[^。！？\n]{0,28}")
            .expect("hook");
    let stop: HashSet<&str> = [
        "然后", "于是", "突然", "只见", "这时", "不禁", "心中", "众人", "有人", "对方", "自己",
        "他们", "她们", "我们", "你们", "一个", "这个", "那个", "什么", "怎么", "因为", "所以",
        "但是", "可是", "如果", "虽然", "不过", "已经", "正在",
    ]
    .into_iter()
    .collect();
    let mut seen = HashSet::new();
    let mut found = Vec::new();
    let mut push = |kind: &str, name: &str, detail: &str| {
        let cleaned =
            name.trim_start_matches(['在', '从', '到', '往', '把', '被', '让', '向', '与', '和']);
        let cleaned = cleaned.trim();
        let len = cleaned.chars().count();
        if !(2..=if kind == "hook" { 18 } else { 8 }).contains(&len) || stop.contains(cleaned) {
            return;
        }
        let id = format!("{kind}:{cleaned}");
        if !seen.insert(id.clone()) {
            return;
        }
        found.push(json!({ "id": id, "kind": kind, "name": cleaned, "detail": detail }));
    };
    for caps in speaker.captures_iter(sample) {
        if let Some(name) = caps.get(1) {
            push("character", name.as_str(), &candidate_excerpt(sample, name));
        }
    }
    for caps in place.captures_iter(sample) {
        if let Some(name) = caps.get(1) {
            push("location", name.as_str(), &candidate_excerpt(sample, name));
        }
    }
    let mut hooks = 0;
    for caps in hook.captures_iter(sample) {
        if hooks >= 5 {
            break;
        }
        let sentence = caps.get(0).map(|item| item.as_str().trim()).unwrap_or("");
        if sentence.chars().count() < 4 {
            continue;
        }
        let name: String = sentence.chars().take(18).collect();
        push("hook", &name, sentence);
        hooks += 1;
    }
    found
}

fn candidate_excerpt(sample: &str, matched: regex::Match<'_>) -> String {
    let before: Vec<char> = sample[..matched.start()]
        .chars()
        .rev()
        .take_while(|c| !matches!(c, '\n' | '。' | '！' | '？'))
        .take(30)
        .collect();
    let after: String = sample[matched.end()..]
        .chars()
        .take_while(|c| !matches!(c, '\n' | '。' | '！' | '？'))
        .take(60)
        .collect();
    format!(
        "{}{}{after}",
        before.into_iter().rev().collect::<String>(),
        matched.as_str()
    )
}

fn html_from_text(text: &str) -> String {
    let mut html = String::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        html.push_str("<p>");
        html.push_str(&escape_html(trimmed));
        html.push_str("</p>");
    }
    if html.is_empty() {
        "<p></p>".into()
    } else {
        html
    }
}

fn escape_html(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn field(value: Option<&Value>, default: &str) -> String {
    value
        .and_then(|item| item.as_str())
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .unwrap_or(default)
        .to_string()
}

impl Library {
    pub fn import_txt(&self, options: &Value) -> Result<Project> {
        let name = field(options.get("projectName"), "未命名作品");
        let project = self.create_project(ProjectInput {
            workspace_id: options
                .get("workspaceId")
                .and_then(|value| value.as_str())
                .map(str::to_string),
            name: Some(name),
            description: options
                .get("description")
                .and_then(|value| value.as_str())
                .map(str::to_string),
            template: options
                .get("template")
                .and_then(|value| value.as_str())
                .map(str::to_string),
            ..Default::default()
        })?;
        let volumes = options
            .get("volumes")
            .and_then(|value| value.as_array())
            .cloned()
            .unwrap_or_default();
        let mut order = 0i64;
        for volume in volumes {
            order += 1;
            let volume_node = self.create_outline_node(OutlineNodeInput {
                project_id: Some(project.id.clone()),
                title: Some(field(volume.get("title"), "分卷")),
                level: Some("volume".into()),
                order: Some(order),
                parent_id: Some(None),
                ..Default::default()
            })?;
            let chapters = volume
                .get("chapters")
                .and_then(|value| value.as_array())
                .cloned()
                .unwrap_or_default();
            for chapter in chapters {
                order += 1;
                let node = self.create_outline_node(OutlineNodeInput {
                    project_id: Some(project.id.clone()),
                    parent_id: Some(Some(volume_node.id.clone())),
                    title: Some(field(chapter.get("title"), "章节")),
                    level: Some("chapter".into()),
                    order: Some(order),
                    ..Default::default()
                })?;
                let content = chapter
                    .get("content")
                    .and_then(|value| value.as_str())
                    .unwrap_or("");
                let chapter_id = node.id.clone();
                let words = count_words(content);
                let now = iso_now();
                let block_id = format!("blk_{chapter_id}");
                self.save_blocks(
                    &project.id,
                    &chapter_id,
                    vec![ContentBlock {
                        id: block_id,
                        node_id: chapter_id.clone(),
                        block_type: "paragraph".into(),
                        content: json!(html_from_text(content)),
                        order: 0,
                        word_count: words,
                        hash: String::new(),
                        mentioned_character_ids: Vec::new(),
                        created_at: now.clone(),
                        updated_at: now,
                    }],
                )?;
            }
        }
        let workspace_id = project.workspace_id.clone();
        if let Some(people) = options.get("characters").and_then(|value| value.as_array()) {
            for person in people {
                let person_name = field(person.get("name"), "");
                if person_name.is_empty() {
                    continue;
                }
                self.create_character(json!({
                    "projectId": project.id,
                    "workspaceId": workspace_id,
                    "name": person_name,
                    "role": "supporting",
                    "summary": field(person.get("summary"), "从书稿中确认"),
                }))?;
            }
        }
        if let Some(places) = options.get("locations").and_then(|value| value.as_array()) {
            for place in places {
                let place_name = field(place.get("name"), "");
                if place_name.is_empty() {
                    continue;
                }
                self.create_location(json!({
                    "projectId": project.id,
                    "workspaceId": workspace_id,
                    "name": place_name,
                    "summary": field(place.get("summary"), "从书稿中确认"),
                }))?;
            }
        }
        if let Some(hooks) = options.get("hooks").and_then(|value| value.as_array()) {
            for hook in hooks {
                let title = field(hook.get("title"), "");
                if title.is_empty() {
                    continue;
                }
                self.create_hook(json!({
                    "projectId": project.id,
                    "title": title,
                    "content": field(hook.get("content"), ""),
                }))?;
            }
        }
        Ok(project)
    }
}

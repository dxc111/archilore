//! Gather what a packet may use, once per turn. Nothing here depends on the
//! degradation level; selection and budgeting happen in `packet`.

use super::budget::Budget;
use super::packet::{Cursor, PacketError, PacketInput, ProseFallback};
use crate::style::{load_desk, DeskStyle};
use archilore_library::{Library, OutlineNode};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

pub(crate) struct Summary {
    pub title: String,
    pub text: String,
    /// Stored short form (about 40 characters); empty when missing.
    pub brief: String,
}

/// A finished volume before the current one, as one line.
pub(crate) struct VolumeLine {
    pub title: String,
    pub text: String,
}

pub(crate) struct Thread {
    pub label: String,
    pub due: bool,
}

#[derive(Default)]
pub(crate) struct ChapterWindow {
    pub before: String,
    pub after: String,
    pub used_unsaved: bool,
}

pub(crate) struct Material {
    pub desk: DeskStyle,
    pub plan: archilore_library::PlanChain,
    pub order: Vec<OutlineNode>,
    pub node_index: Option<usize>,
    pub characters: Vec<Value>,
    pub locations: Vec<Value>,
    /// Factions, items, terms, power systems and custom entries.
    pub entries: Vec<Value>,
    pub relationships: Vec<Value>,
    /// Earlier volumes that have a volume summary; their chapters are not
    /// listed one by one.
    pub volumes: Vec<VolumeLine>,
    /// The current volume's own summary, if any.
    pub volume_summary: Option<String>,
    /// Summaries of prose nodes before the current one, in reading order.
    pub summaries: Vec<Summary>,
    /// Prose nodes before the current one that have no summary yet.
    pub unsummarized: usize,
    /// Full text of earlier chapters, when the whole book is small.
    pub previous_prose: Option<Vec<(String, String)>>,
    pub chapter: Option<ChapterWindow>,
    pub threads: Vec<Thread>,
    /// Characters linked to the current or the last ten prose nodes.
    pub recent_ids: HashSet<String>,
    /// Characters bound to the current chapter or mentioned in its prose.
    pub present_ids: Vec<String>,
    /// Enabled technique packs: (pack, `always` | `auto`).
    pub skills: Vec<(archilore_skills::Skill, String)>,
}

impl Material {
    pub fn node(&self) -> Option<&OutlineNode> {
        self.node_index.map(|i| &self.order[i])
    }

    pub fn next_prose_node(&self) -> Option<&OutlineNode> {
        let index = self.node_index?;
        self.order[index + 1..].iter().find(|n| is_prose(n))
    }

    fn position(&self, id: &str) -> Option<usize> {
        self.order.iter().position(|n| n.id == id)
    }
}

/// Nodes that carry prose. Volumes and parts only group them.
pub(crate) fn is_prose(node: &OutlineNode) -> bool {
    !matches!(node.level.as_str(), "volume" | "part")
}

fn err(e: impl std::fmt::Display) -> PacketError {
    PacketError::Library(e.to_string())
}

fn by_creation(items: &mut [Value]) {
    items.sort_by(|a, b| {
        let key = |v: &Value| {
            (
                v["createdAt"].as_str().unwrap_or("").to_string(),
                v["id"].as_str().unwrap_or("").to_string(),
            )
        };
        key(a).cmp(&key(b))
    });
}

pub(crate) fn gather(
    lib: &Library,
    input: &PacketInput<'_>,
    budget: &Budget,
) -> Result<Material, PacketError> {
    let desk = load_desk(lib, input.project_id).map_err(err)?;
    let order = lib.reading_order(input.project_id).map_err(err)?;
    let node_index = match input.node_id {
        Some(id) => Some(
            order
                .iter()
                .position(|n| n.id == id)
                .ok_or_else(|| PacketError::Library("当前章节未找到".into()))?,
        ),
        None => None,
    };
    let as_of = node_index.map(|i| order[i].id.as_str());
    let never = |v: &Value| v["contextMode"] == "never";
    let mut characters = lib.list_characters(input.project_id).map_err(err)?;
    let mut locations = lib.list_locations(input.project_id).map_err(err)?;
    let mut entries = lib.list_entries(input.project_id).map_err(err)?;
    characters.retain(|v| !never(v));
    locations.retain(|v| !never(v));
    entries.retain(|v| !never(v));
    by_creation(&mut characters);
    by_creation(&mut locations);
    by_creation(&mut entries);
    // State as of this chapter, not the latest in the book (§9.3).
    for (kind, list) in [
        ("character", &mut characters),
        ("location", &mut locations),
        ("entry", &mut entries),
    ] {
        let states = lib
            .state_as_of(input.project_id, kind, as_of)
            .map_err(err)?;
        for item in list.iter_mut() {
            let state = item["id"].as_str().and_then(|id| states.get(id));
            item["currentState"] = state.map_or(Value::Null, |s| serde_json::json!(s));
        }
    }
    let relationships = lib.list_relationships(input.project_id).map_err(err)?;

    let before_end = node_index.unwrap_or(order.len());
    let stored: HashMap<String, (String, String)> = lib
        .rolling_summaries(input.project_id)
        .map_err(err)?
        .into_iter()
        .filter_map(|row| {
            let id = row["nodeId"].as_str()?.to_string();
            let text = row["summary"].as_str()?.trim().to_string();
            let brief = row["brief"].as_str().unwrap_or("").trim().to_string();
            (!text.is_empty()).then_some((id, (text, brief)))
        })
        .collect();
    let current_volume = node_index.and_then(|i| order[i].parent_id.clone());
    // Earlier volumes with a summary stand for their chapters.
    let mut volumes = Vec::new();
    let mut covered: Vec<&str> = Vec::new();
    for v in order[..before_end]
        .iter()
        .filter(|n| !is_prose(n) && Some(&n.id) != current_volume.as_ref())
    {
        if let Some((text, _)) = stored.get(&v.id) {
            volumes.push(VolumeLine {
                title: v.title.clone(),
                text: text.clone(),
            });
            covered.push(v.id.as_str());
        }
    }
    let volume_summary = current_volume
        .as_ref()
        .and_then(|v| stored.get(v))
        .map(|(text, _)| text.clone());
    let mut summaries = Vec::new();
    let mut unsummarized = 0;
    for node in order[..before_end].iter().filter(|n| is_prose(n)) {
        if node
            .parent_id
            .as_deref()
            .is_some_and(|p| covered.contains(&p))
        {
            continue;
        }
        match stored.get(&node.id) {
            Some((text, brief)) => summaries.push(Summary {
                title: node.title.clone(),
                text: text.clone(),
                brief: brief.clone(),
            }),
            None if node.word_count > 0 => unsummarized += 1,
            None => {}
        }
    }

    // Small books send earlier chapters whole. Word counts are close to
    // tokens for Chinese prose; load the text only when it can fit.
    let earlier: Vec<&OutlineNode> = match node_index {
        Some(_) => order[..before_end]
            .iter()
            .filter(|n| is_prose(n) && n.word_count > 0)
            .collect(),
        None => Vec::new(),
    };
    let earlier_words: i64 = earlier.iter().map(|n| n.word_count).sum();
    let previous_prose = if !earlier.is_empty() && (earlier_words as usize) <= budget.input / 3 {
        let mut chapters = Vec::new();
        for node in earlier {
            let text = lib.chapter_prose(input.project_id, &node.id).map_err(err)?;
            if !text.trim().is_empty() {
                chapters.push((node.title.clone(), text));
            }
        }
        Some(chapters)
    } else {
        None
    };

    let mut present_ids = Vec::new();
    let mut chapter = None;
    if let Some(index) = node_index {
        let node = &order[index];
        present_ids.extend(node.character_ids.iter().cloned());
        let blocks = lib.load_blocks(input.project_id, &node.id).map_err(err)?;
        for id in blocks.iter().flat_map(|b| b.mentioned_character_ids.iter()) {
            if !present_ids.contains(id) {
                present_ids.push(id.clone());
            }
        }
        let saved = lib.chapter_prose(input.project_id, &node.id).map_err(err)?;
        chapter = Some(window(
            &saved,
            input.cursor.filter(|c| c.node_id == node.id),
            input.fallback,
            input.selection,
        ));
    }

    let mut recent_ids = HashSet::new();
    let prose_before: Vec<&OutlineNode> =
        order[..before_end].iter().filter(|n| is_prose(n)).collect();
    for node in prose_before.iter().rev().take(10) {
        recent_ids.extend(node.character_ids.iter().cloned());
    }
    recent_ids.extend(present_ids.iter().cloned());

    let mut skills = Vec::new();
    if !desk.skills.is_empty() {
        let available = archilore_skills::list(lib.data_root());
        for (name, mode) in &desk.skills {
            let used_here = input.session_skills.iter().any(|s| s == name);
            if let Some(skill) = available.iter().find(|s| &s.name == name) {
                skills.push((
                    skill.clone(),
                    if used_here {
                        "always".into()
                    } else {
                        mode.clone()
                    },
                ));
            }
        }
    }
    let plan = lib
        .plan_chain(input.project_id, input.node_id)
        .map_err(err)?;
    let mut material = Material {
        desk,
        plan,
        order,
        node_index,
        characters,
        locations,
        entries,
        relationships,
        volumes,
        volume_summary,
        summaries,
        unsummarized,
        previous_prose,
        chapter,
        threads: Vec::new(),
        recent_ids,
        present_ids,
        skills,
    };
    material.threads = threads(lib, input.project_id, &material)?;
    Ok(material)
}

/// Open foreshadowing and hooks planted no later than the current chapter.
fn threads(lib: &Library, project: &str, m: &Material) -> Result<Vec<Thread>, PacketError> {
    let here = m.node_index.unwrap_or(m.order.len());
    let current = m.node().map(|n| n.id.clone());
    let planted_by_now = |id: Option<&str>| match id.and_then(|id| m.position(id)) {
        Some(at) => at <= here,
        None => true,
    };
    let mut out = Vec::new();
    for row in lib.list_hooks(project).map_err(err)? {
        if matches!(row["status"].as_str(), Some("resolved" | "abandoned"))
            || !planted_by_now(row["plantedNodeId"].as_str())
        {
            continue;
        }
        let due = current.is_some() && row["expectedNodeId"].as_str() == current.as_deref();
        let mut label = format!(
            "{}：{}",
            row["title"].as_str().unwrap_or(""),
            super::clip(row["content"].as_str().unwrap_or(""), 60)
        );
        if let Some(title) = row["expectedNodeTitle"].as_str().filter(|t| !t.is_empty()) {
            label.push_str(&format!("（计划在「{title}」回收）"));
        }
        out.push(Thread { label, due });
    }
    out.sort_by_key(|t| !t.due);
    Ok(out)
}

/// Locate the cursor in the saved chapter. The editor flushes before it
/// sends, so the saved text usually matches; when it does not, the editor's
/// own window is used and the provenance says so.
pub(crate) fn window(
    saved: &str,
    cursor: Option<&Cursor>,
    fallback: Option<&ProseFallback>,
    selection: Option<&str>,
) -> ChapterWindow {
    let usable_fallback = fallback.filter(|f| !f.before.is_empty() || !f.after.is_empty());
    let split = match cursor {
        Some(cursor) => locate(saved, cursor),
        None if saved.is_empty() && usable_fallback.is_some() => None,
        None => Some(saved.len()),
    };
    match (split, usable_fallback) {
        (Some(at), _) => {
            let mut after = &saved[at..];
            if let Some(selected) = selection.filter(|s| !s.is_empty()) {
                after = after.strip_prefix(selected).unwrap_or(after);
            }
            ChapterWindow {
                before: saved[..at].to_string(),
                after: after.to_string(),
                used_unsaved: false,
            }
        }
        (None, Some(fallback)) => ChapterWindow {
            before: fallback.before.clone(),
            after: fallback.after.clone(),
            used_unsaved: true,
        },
        (None, None) => ChapterWindow {
            before: saved.to_string(),
            after: String::new(),
            used_unsaved: false,
        },
    }
}

fn locate(text: &str, cursor: &Cursor) -> Option<usize> {
    let byte = utf16_to_byte(text, cursor.offset)?;
    let quote = cursor.quote_before.as_str();
    if text[..byte].ends_with(quote) {
        return Some(byte);
    }
    if quote.chars().count() < 4 {
        return None;
    }
    text.match_indices(quote)
        .map(|(start, _)| start + quote.len())
        .min_by_key(|end| end.abs_diff(byte))
}

fn utf16_to_byte(text: &str, offset: usize) -> Option<usize> {
    let mut units = 0usize;
    for (byte, ch) in text.char_indices() {
        if units >= offset {
            return (units == offset).then_some(byte);
        }
        units += ch.len_utf16();
    }
    (units == offset).then_some(text.len())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cursor(offset: usize, quote: &str) -> Cursor {
        Cursor {
            node_id: "n".into(),
            offset,
            quote_before: quote.into(),
        }
    }

    #[test]
    fn cursor_is_found_by_offset_then_by_quote_then_falls_back() {
        let saved = "第一段。\n\n第二段写到这里。后面还有一句。";
        let at = "第一段。\n\n第二段写到这里。".encode_utf16().count();
        let w = window(saved, Some(&cursor(at, "写到这里。")), None, None);
        assert!(w.before.ends_with("写到这里。"));
        assert_eq!(w.after, "后面还有一句。");
        assert!(!w.used_unsaved);

        let w = window(saved, Some(&cursor(3, "第二段写到这里。")), None, None);
        assert!(w.before.ends_with("写到这里。"), "nearest quote wins");

        let fallback = ProseFallback {
            before: "编辑器里还没保存的字".into(),
            after: String::new(),
        };
        let w = window(
            saved,
            Some(&cursor(3, "完全对不上的引文")),
            Some(&fallback),
            None,
        );
        assert!(w.used_unsaved);
        assert_eq!(w.before, "编辑器里还没保存的字");

        let w = window(saved, None, None, None);
        assert_eq!(w.before, saved);
    }

    /// Shared with tests/unit/cowrite-anchor.test.ts: the editor and the
    /// saved prose must agree on cursor offsets.
    #[test]
    fn editor_offsets_match_saved_prose() {
        let fixture: serde_json::Value =
            serde_json::from_str(include_str!("../../../../tests/fixtures/prose-offset.json"))
                .unwrap();
        let saved = archilore_library::prose_text(&fixture["html"]);
        let quote = fixture["cursorAfter"].as_str().unwrap();
        let offset = fixture["expectedOffset"].as_u64().unwrap() as usize;
        let w = window(&saved, Some(&cursor(offset, quote)), None, None);
        assert!(w.before.ends_with(quote), "{:?}", w.before);
        assert_eq!(w.after, "结束。");
        assert!(!w.used_unsaved);
    }

    #[test]
    fn selection_is_removed_from_the_text_after_the_cursor() {
        let saved = "前文。选中的句子。后文。";
        let at = "前文。".encode_utf16().count();
        let w = window(
            saved,
            Some(&cursor(at, "前文。")),
            None,
            Some("选中的句子。"),
        );
        assert_eq!(w.before, "前文。");
        assert_eq!(w.after, "后文。");
    }
}

//! Which characters and places this turn is about.
//!
//! Order of sources (AI_DESIGN.md §4.2): bound to the chapter or mentioned in
//! it; attached by the author; named in the request, selection, prose window
//! or recent dialogue; one relationship hop from the present cast; the
//! chapter's location.

use super::sources::Material;
use aho_corasick::{AhoCorasick, MatchKind};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

#[derive(Default, Debug)]
pub(crate) struct Picked {
    pub present_chars: Vec<usize>,
    pub matched_chars: Vec<usize>,
    pub related_chars: Vec<usize>,
    pub present_locs: Vec<usize>,
    pub matched_locs: Vec<usize>,
    pub present_entries: Vec<usize>,
    pub matched_entries: Vec<usize>,
    /// Rules marked "auto" whose title the turn mentions.
    pub rules: Vec<usize>,
    /// Names shared by more than one entry; skipped by the matcher.
    pub ambiguous: Vec<String>,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
enum Target {
    Char(usize),
    Loc(usize),
    Entry(usize),
}

fn names_of(item: &Value) -> Vec<String> {
    let mut out = vec![item["name"].as_str().unwrap_or("").trim().to_string()];
    if let Some(aliases) = item["aliases"].as_array() {
        out.extend(
            aliases
                .iter()
                .filter_map(Value::as_str)
                .map(|a| a.trim().to_string()),
        );
    }
    out.retain(|n| !n.is_empty());
    out
}

fn id_of(item: &Value) -> &str {
    item["id"].as_str().unwrap_or("")
}

pub(crate) fn pick(m: &Material, source: &str, attached: &[String]) -> Picked {
    let mut picked = Picked::default();
    let wanted: BTreeSet<&str> = m
        .present_ids
        .iter()
        .chain(attached.iter())
        .map(String::as_str)
        .collect();
    let always = |v: &Value| v["contextMode"] == "always";
    for (i, c) in m.characters.iter().enumerate() {
        if wanted.contains(id_of(c)) || always(c) {
            picked.present_chars.push(i);
        }
    }
    for (i, e) in m.entries.iter().enumerate() {
        if wanted.contains(id_of(e)) || always(e) {
            picked.present_entries.push(i);
        }
    }
    let place = m
        .node()
        .map(|n| n.location.trim().to_string())
        .unwrap_or_default();
    for (i, l) in m.locations.iter().enumerate() {
        let here = !place.is_empty() && (id_of(l) == place || l["name"].as_str() == Some(&place));
        if here || always(l) || attached.iter().any(|a| a == id_of(l)) {
            picked.present_locs.push(i);
        }
    }
    // A place brings the places that contain it (and their rules).
    let mut chain = picked.present_locs.clone();
    while let Some(i) = chain.pop() {
        if let Some(parent) = m.locations[i]["parentId"].as_str() {
            if let Some(p) = m.locations.iter().position(|l| id_of(l) == parent) {
                if !picked.present_locs.contains(&p) && picked.present_locs.len() < 8 {
                    picked.present_locs.push(p);
                    chain.push(p);
                }
            }
        }
    }

    // Name index. A name owned by two entries is ambiguous; one-character
    // names match too much prose. Neither is matched automatically.
    let mut owners: BTreeMap<String, BTreeSet<Target>> = BTreeMap::new();
    for (i, c) in m.characters.iter().enumerate() {
        for name in names_of(c) {
            owners.entry(name).or_default().insert(Target::Char(i));
        }
    }
    for (i, l) in m.locations.iter().enumerate() {
        for name in names_of(l) {
            owners.entry(name).or_default().insert(Target::Loc(i));
        }
    }
    for (i, e) in m.entries.iter().enumerate() {
        for name in names_of(e) {
            owners.entry(name).or_default().insert(Target::Entry(i));
        }
    }
    let mut patterns = Vec::new();
    let mut targets = Vec::new();
    for (name, set) in owners {
        if name.chars().count() < 2 {
            continue;
        }
        if set.len() > 1 {
            picked.ambiguous.push(name);
            continue;
        }
        patterns.push(name);
        targets.push(*set.iter().next().expect("one owner"));
    }
    let mut hits = BTreeSet::new();
    if !patterns.is_empty() && !source.is_empty() {
        if let Ok(matcher) = AhoCorasick::builder()
            .match_kind(MatchKind::LeftmostLongest)
            .ascii_case_insensitive(true)
            .build(&patterns)
        {
            for found in matcher.find_iter(source) {
                hits.insert(targets[found.pattern().as_usize()]);
            }
        }
    }
    for target in hits {
        match target {
            Target::Char(i) if !picked.present_chars.contains(&i) => picked.matched_chars.push(i),
            Target::Loc(i) if !picked.present_locs.contains(&i) => picked.matched_locs.push(i),
            Target::Entry(i) if !picked.present_entries.contains(&i) => {
                picked.matched_entries.push(i)
            }
            _ => {}
        }
    }

    picked.rules = m
        .desk
        .auto_rules
        .iter()
        .enumerate()
        .filter(|(_, (title, content))| rule_matches(title, content, source))
        .map(|(i, _)| i)
        .collect();

    let cast: BTreeSet<&str> = picked
        .present_chars
        .iter()
        .map(|&i| id_of(&m.characters[i]))
        .collect();
    let mut related = BTreeSet::new();
    for r in &m.relationships {
        let (a, b) = (
            r["sourceId"].as_str().unwrap_or(""),
            r["targetId"].as_str().unwrap_or(""),
        );
        for (here, other) in [(a, b), (b, a)] {
            if cast.contains(here) {
                if let Some(i) = m.characters.iter().position(|c| id_of(c) == other) {
                    if !picked.present_chars.contains(&i) && !picked.matched_chars.contains(&i) {
                        related.insert(i);
                    }
                }
            }
        }
    }
    picked.related_chars = related.into_iter().collect();
    picked
}

/// Match a rule against this turn's text by title or distinctive content keywords
/// (so abstract titles like "铁律一" still recall when their subject appears).
pub(crate) fn rule_matches(title: &str, content: &str, source: &str) -> bool {
    if source.is_empty() {
        return false;
    }
    let title = title.trim();
    if title.chars().count() >= 2 && source.contains(title) {
        return true;
    }
    const STOP_PHRASES: &[&str] = &[
        "必须", "不可", "不得", "严禁", "禁止", "绝不", "不能", "无法", "如果", "所有",
        "之后", "之前", "以后", "以前", "将会", "需要", "付出", "代价", "否则", "并且",
        "或者", "可以", "应该", "已经", "没有", "一个", "任何", "每次", "只要", "唯有",
        "一旦", "不许", "只能",
    ];
    let mut cleaned = content.to_string();
    for phrase in STOP_PHRASES {
        cleaned = cleaned.replace(phrase, " ");
    }
    let is_sep = |c: char| {
        c.is_whitespace()
            || matches!(
                c,
                '，' | '。'
                    | '、'
                    | '；'
                    | '：'
                    | '！'
                    | '？'
                    | '（'
                    | '）'
                    | '「'
                    | '」'
                    | '『'
                    | '』'
                    | '《'
                    | '》'
                    | '“'
                    | '”'
                    | '"'
                    | '\''
                    | ','
                    | '.'
                    | ';'
                    | ':'
                    | '('
                    | ')'
                    | '-'
                    | '—'
                    | '…'
                    | '/'
            )
    };
    let is_particle = |c: char| {
        matches!(
            c,
            '的' | '了'
                | '在'
                | '是'
                | '有'
                | '和'
                | '与'
                | '或'
                | '这'
                | '那'
                | '他'
                | '她'
                | '它'
                | '我'
                | '你'
                | '也'
                | '都'
                | '就'
                | '把'
                | '被'
                | '对'
                | '给'
                | '从'
                | '向'
                | '到'
                | '以'
                | '而'
                | '为'
                | '于'
                | '之'
                | '其'
                | '不'
                | '没'
                | '会'
                | '要'
                | '能'
                | '可'
        )
    };
    let lower_source = source.to_lowercase();
    for seg in cleaned.split(is_sep).map(str::trim).filter(|s| !s.is_empty()) {
        let chars: Vec<char> = seg.chars().collect();
        if chars.iter().all(|c| c.is_ascii_alphanumeric() || *c == '_') {
            if chars.len() >= 3 && lower_source.contains(&seg.to_lowercase()) {
                return true;
            }
            continue;
        }
        let len = chars.len();
        if (2..=4).contains(&len) {
            if !chars.iter().any(|&c| is_particle(c)) && source.contains(seg) {
                return true;
            }
            continue;
        }
        // Longer CJK clause: check 4-char windows and particle-free 3-char windows.
        for win in chars.windows(4) {
            let candidate: String = win.iter().collect();
            if source.contains(&candidate) {
                return true;
            }
        }
        for win in chars.windows(3) {
            if win.iter().any(|&c| is_particle(c)) {
                continue;
            }
            let candidate: String = win.iter().collect();
            if source.contains(&candidate) {
                return true;
            }
        }
    }
    false
}

/// Relationship lines for one character, naming the other side.
pub(crate) fn relations_of(m: &Material, index: usize) -> Vec<String> {
    let id = id_of(&m.characters[index]);
    let name_of = |other: &str| {
        m.characters
            .iter()
            .find(|c| id_of(c) == other)
            .and_then(|c| c["name"].as_str())
            .map(str::to_string)
    };
    let mut lines = Vec::new();
    for r in &m.relationships {
        let (a, b) = (
            r["sourceId"].as_str().unwrap_or(""),
            r["targetId"].as_str().unwrap_or(""),
        );
        let other = if a == id {
            b
        } else if b == id {
            a
        } else {
            continue;
        };
        let Some(name) = name_of(other) else { continue };
        let kind = r["type"].as_str().unwrap_or("").trim();
        let note = super::clip(r["description"].as_str().unwrap_or(""), 30);
        let mut line = format!("与{name}：{kind}");
        if !note.is_empty() {
            line.push_str(&format!("，{note}"));
        }
        lines.push(line);
    }
    lines.sort();
    lines
}

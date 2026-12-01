//! Manuscript index: paragraphs with an FTS5 trigram table for free-text
//! search (three characters or more), and a mention table filled by a name
//! matcher so two-character names are found too. The block files and the
//! database are not one transaction; `ensure_indexed` heals any drift.

use crate::{Library, Result};
use aho_corasick::{AhoCorasick, MatchKind};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::{BTreeMap, BTreeSet, HashMap};

fn hash(text: &str) -> String {
    format!("{:x}", Sha256::digest(text.as_bytes()))[..16].to_string()
}

/// Paragraphs as the editor and the co-writer see them.
pub fn paragraphs(prose: &str) -> Vec<&str> {
    prose
        .split("\n\n")
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .collect()
}

/// Names the matcher looks for: (kind, id) per unambiguous name of two
/// characters or more.
struct Names {
    matcher: Option<AhoCorasick>,
    owners: Vec<(String, String)>,
    signature: String,
}

fn names(conn: &Connection, project_id: &str) -> Result<Names> {
    let mut owners: BTreeMap<String, BTreeSet<(String, String)>> = BTreeMap::new();
    for (kind, table) in [
        ("character", "characters"),
        ("location", "locations"),
        ("entry", "lore_entries"),
    ] {
        let mut stmt = conn.prepare(&format!(
            "SELECT id, name, aliases FROM {table} WHERE context_mode != 'never' AND ({})",
            crate::lore::VISIBLE_TO_PROJECT
        ))?;
        let rows = stmt
            .query_map([project_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        for (id, name, aliases) in rows {
            let mut all = vec![name];
            if let Ok(Value::Array(list)) = serde_json::from_str::<Value>(&aliases) {
                all.extend(list.iter().filter_map(Value::as_str).map(str::to_string));
            }
            for n in all {
                let n = n.trim().to_string();
                if n.chars().count() >= 2 {
                    owners
                        .entry(n)
                        .or_default()
                        .insert((kind.to_string(), id.clone()));
                }
            }
        }
    }
    let mut patterns = Vec::new();
    let mut targets = Vec::new();
    for (name, set) in owners {
        if set.len() == 1 {
            patterns.push(name);
            targets.push(set.into_iter().next().expect("one owner"));
        }
    }
    let signature = hash(&format!("{patterns:?}{targets:?}"));
    let matcher = (!patterns.is_empty())
        .then(|| {
            AhoCorasick::builder()
                .match_kind(MatchKind::LeftmostLongest)
                .ascii_case_insensitive(true)
                .build(&patterns)
                .ok()
        })
        .flatten();
    Ok(Names {
        matcher,
        owners: targets,
        signature,
    })
}

/// Rewrite one chapter's index. Returns how many paragraph rows changed.
fn index_into(
    conn: &Connection,
    project_id: &str,
    node_id: &str,
    prose: &str,
    names: &Names,
) -> Result<usize> {
    let wanted = paragraphs(prose);
    let mut existing: HashMap<i64, (i64, String)> = HashMap::new();
    {
        let mut stmt =
            conn.prepare("SELECT ord, id, hash FROM prose_paragraphs WHERE node_id = ?1")?;
        for row in stmt.query_map([node_id], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, String>(2)?,
            ))
        })? {
            let (ord, id, h) = row?;
            existing.insert(ord, (id, h));
        }
    }
    let mut written = 0;
    for (ord, text) in wanted.iter().enumerate() {
        let ord = ord as i64;
        let h = hash(text);
        match existing.remove(&ord) {
            Some((_, old)) if old == h => {}
            Some((id, _)) => {
                conn.execute(
                    "UPDATE prose_paragraphs SET text = ?1, hash = ?2 WHERE id = ?3",
                    params![text, h, id],
                )?;
                written += 1;
            }
            None => {
                conn.execute(
                    "INSERT INTO prose_paragraphs (project_id, node_id, ord, hash, text) VALUES (?1, ?2, ?3, ?4, ?5)",
                    params![project_id, node_id, ord, h, text],
                )?;
                written += 1;
            }
        }
    }
    for (_, (id, _)) in existing {
        conn.execute("DELETE FROM prose_paragraphs WHERE id = ?1", [id])?;
        written += 1;
    }
    mentions_into(conn, project_id, node_id, &wanted, names)?;
    conn.execute(
        "UPDATE outline_nodes SET index_hash = ?1 WHERE id = ?2",
        params![format!("{}:{}", hash(prose), names.signature), node_id],
    )?;
    Ok(written)
}

fn mentions_into(
    conn: &Connection,
    project_id: &str,
    node_id: &str,
    paras: &[&str],
    names: &Names,
) -> Result<()> {
    conn.prepare_cached("DELETE FROM entity_mentions WHERE node_id = ?1")?
        .execute([node_id])?;
    let Some(matcher) = &names.matcher else {
        return Ok(());
    };
    let mut insert = conn.prepare_cached(
        "INSERT OR IGNORE INTO entity_mentions (project_id, kind, entity_id, node_id, ord) VALUES (?1, ?2, ?3, ?4, ?5)",
    )?;
    for (ord, text) in paras.iter().enumerate() {
        let hits: BTreeSet<usize> = matcher
            .find_iter(text)
            .map(|m| m.pattern().as_usize())
            .collect();
        for hit in hits {
            let (kind, id) = &names.owners[hit];
            insert.execute(params![project_id, kind, id, node_id, ord as i64])?;
        }
    }
    Ok(())
}

/// Refresh only `entity_mentions` from already-indexed paragraphs in SQLite,
/// avoiding block file reads and FTS5 rewrites when only entity names changed.
fn refresh_mentions_only(
    conn: &Connection,
    project_id: &str,
    node_id: &str,
    prose_hash: &str,
    names: &Names,
) -> Result<()> {
    let paras: Vec<String> = {
        let mut stmt = conn.prepare_cached(
            "SELECT text FROM prose_paragraphs WHERE node_id = ?1 ORDER BY ord",
        )?;
        let rows = stmt
            .query_map([node_id], |r| r.get::<_, String>(0))?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        rows
    };
    let refs: Vec<&str> = paras.iter().map(String::as_str).collect();
    mentions_into(conn, project_id, node_id, &refs, names)?;
    conn.prepare_cached("UPDATE outline_nodes SET index_hash = ?1 WHERE id = ?2")?
        .execute(params![format!("{prose_hash}:{}", names.signature), node_id])?;
    Ok(())
}

impl Library {
    /// Index one chapter from its saved prose. Returns rows changed.
    pub fn index_chapter(&self, project_id: &str, node_id: &str) -> Result<usize> {
        let prose = self.chapter_prose(project_id, node_id)?;
        self.index_prose(project_id, node_id, &prose)
    }

    /// Index prose that was just saved, without reading the file back.
    pub(crate) fn index_prose(
        &self,
        project_id: &str,
        node_id: &str,
        prose: &str,
    ) -> Result<usize> {
        self.with_conn(|conn| {
            let names = names(conn, project_id)?;
            index_into(conn, project_id, node_id, prose, &names)
        })
    }

    /// Fast mention-only refresh for chapters already indexed under an older
    /// names signature. No-op when entity names have not changed since indexing.
    pub fn ensure_mentions_fresh(&self, project_id: &str) -> Result<usize> {
        let (names, stale): (Names, Vec<(String, String)>) = self.with_conn(|conn| {
            let names = names(conn, project_id)?;
            let suffix = format!(":{}", names.signature);
            let mut stmt = conn.prepare(
                "SELECT id, index_hash FROM outline_nodes
                 WHERE project_id = ?1 AND deleted_at IS NULL
                   AND level NOT IN ('volume', 'part')
                   AND index_hash != ''",
            )?;
            let rows = stmt
                .query_map([project_id], |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            let stale: Vec<(String, String)> = rows
                .into_iter()
                .filter(|(_, h)| !h.ends_with(&suffix))
                .map(|(id, h)| {
                    let prose_hash = h.split(':').next().unwrap_or("").to_string();
                    (id, prose_hash)
                })
                .collect();
            Ok((names, stale))
        })?;
        if stale.is_empty() {
            return Ok(0);
        }
        let count = stale.len();
        self.transaction(|conn| {
            for (node_id, prose_hash) in &stale {
                refresh_mentions_only(conn, project_id, node_id, prose_hash, &names)?;
            }
            Ok(())
        })?;
        Ok(count)
    }

    /// Re-index chapters whose prose or the book's names changed since the
    /// last index. Cheap when nothing changed. Returns chapters re-indexed.
    pub fn ensure_indexed(&self, project_id: &str) -> Result<usize> {
        let nodes = self.reading_order(project_id)?;
        let (names, stored): (Names, HashMap<String, String>) = self.with_conn(|conn| {
            let names = names(conn, project_id)?;
            let mut stmt =
                conn.prepare("SELECT id, index_hash FROM outline_nodes WHERE project_id = ?1")?;
            let rows = stmt
                .query_map([project_id], |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
                })?
                .collect::<std::result::Result<HashMap<_, _>, _>>()?;
            Ok((names, rows))
        })?;
        let mut full_updates: Vec<(String, String)> = Vec::new();
        let mut mention_only: Vec<(String, String)> = Vec::new();
        for node in nodes
            .iter()
            .filter(|n| !matches!(n.level.as_str(), "volume" | "part"))
        {
            let prose = self.chapter_prose(project_id, &node.id)?;
            let have = stored.get(&node.id).map(String::as_str).unwrap_or("");
            if prose.is_empty() && have.is_empty() {
                continue;
            }
            let prose_hash = hash(&prose);
            let want = format!("{prose_hash}:{}", names.signature);
            if have == want {
                continue;
            }
            let old_prose_hash = have.split(':').next().unwrap_or("");
            if !old_prose_hash.is_empty() && old_prose_hash == prose_hash {
                mention_only.push((node.id.clone(), prose_hash));
            } else {
                full_updates.push((node.id.clone(), prose));
            }
        }
        let count = full_updates.len() + mention_only.len();
        if count == 0 {
            return Ok(0);
        }
        self.transaction(|conn| {
            for (node_id, prose_hash) in &mention_only {
                refresh_mentions_only(conn, project_id, node_id, prose_hash, &names)?;
            }
            for (node_id, prose) in &full_updates {
                index_into(conn, project_id, node_id, prose, &names)?;
            }
            Ok(())
        })?;
        Ok(count)
    }

    /// Paragraphs containing `query`, in reading order, optionally only
    /// before chapter `before`. Three characters or more use the FTS table.
    pub fn search_prose(
        &self,
        project_id: &str,
        query: &str,
        before: Option<&str>,
        limit: usize,
    ) -> Result<Vec<Value>> {
        let query = query.trim();
        if query.is_empty() {
            return Ok(Vec::new());
        }
        let rows: Vec<(String, i64, String)> = self.with_conn(|conn| {
            let (sql, needle) = if query.chars().count() >= 3 {
                (
                    "SELECT p.node_id, p.ord, p.text FROM prose_paragraphs p
                     JOIN outline_nodes n ON n.id = p.node_id
                     WHERE p.id IN (SELECT rowid FROM prose_fts WHERE prose_fts MATCH ?1)
                       AND p.project_id = ?2 AND n.deleted_at IS NULL",
                    format!("\"{}\"", query.replace('"', "\"\"")),
                )
            } else {
                (
                    "SELECT p.node_id, p.ord, p.text FROM prose_paragraphs p
                     JOIN outline_nodes n ON n.id = p.node_id
                     WHERE instr(p.text, ?1) > 0 AND p.project_id = ?2 AND n.deleted_at IS NULL",
                    query.to_string(),
                )
            };
            let mut stmt = conn.prepare(sql)?;
            let rows = stmt
                .query_map(params![needle, project_id], |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        self.ordered_passages(project_id, rows, before, limit)
    }

    /// Paragraphs where a character, place or entry was named, in reading
    /// order, optionally only before chapter `before`; newest last.
    pub fn mention_passages(
        &self,
        project_id: &str,
        kind: &str,
        entity_id: &str,
        before: Option<&str>,
        limit: usize,
    ) -> Result<Vec<Value>> {
        let rows: Vec<(String, i64, String)> = self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT p.node_id, p.ord, p.text FROM entity_mentions m
                 JOIN prose_paragraphs p ON p.node_id = m.node_id AND p.ord = m.ord
                 JOIN outline_nodes n ON n.id = m.node_id
                 WHERE m.project_id = ?1 AND m.kind = ?2 AND m.entity_id = ?3 AND n.deleted_at IS NULL",
            )?;
            let rows = stmt
                .query_map(params![project_id, kind, entity_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        self.ordered_passages(project_id, rows, before, limit)
    }

    /// Author-facing full-manuscript search in reading order from the beginning
    /// of the book, healing any out-of-date chapter index first.
    pub fn search_manuscript_for_author(
        &self,
        project_id: &str,
        query: &str,
        limit: usize,
    ) -> Result<Value> {
        let query = query.trim();
        if query.is_empty() {
            return Ok(json!({"hits": [], "totalHits": 0, "totalMatches": 0, "truncated": false}));
        }
        self.ensure_indexed(project_id)?;
        let cap = limit.clamp(1, 500);
        let rows: Vec<(String, i64, String)> = self.with_conn(|conn| {
            let (sql, needle) = if query.chars().count() >= 3 {
                (
                    "SELECT p.node_id, p.ord, p.text FROM prose_paragraphs p
                     JOIN outline_nodes n ON n.id = p.node_id
                     WHERE p.id IN (SELECT rowid FROM prose_fts WHERE prose_fts MATCH ?1)
                       AND p.project_id = ?2 AND n.deleted_at IS NULL",
                    format!("\"{}\"", query.replace('"', "\"\"")),
                )
            } else {
                (
                    "SELECT p.node_id, p.ord, p.text FROM prose_paragraphs p
                     JOIN outline_nodes n ON n.id = p.node_id
                     WHERE instr(p.text, ?1) > 0 AND p.project_id = ?2 AND n.deleted_at IS NULL",
                    query.to_string(),
                )
            };
            let mut stmt = conn.prepare(sql)?;
            let rows = stmt
                .query_map(params![needle, project_id], |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?))
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })?;
        let order = self.reading_order(project_id)?;
        let position: HashMap<&str, usize> = order
            .iter()
            .enumerate()
            .map(|(i, n)| (n.id.as_str(), i))
            .collect();
        let title: HashMap<&str, &str> = order
            .iter()
            .map(|n| (n.id.as_str(), n.title.as_str()))
            .collect();
        let mut sorted: Vec<_> = rows
            .into_iter()
            .filter_map(|(node, ord, text)| {
                let count = text.matches(query).count();
                if count == 0 {
                    return None;
                }
                let at = *position.get(node.as_str())?;
                Some((at, ord, node, text, count))
            })
            .collect();
        sorted.sort_by(|a, b| (a.0, a.1).cmp(&(b.0, b.1)));
        let total_hits = sorted.len();
        let total_matches: usize = sorted.iter().map(|item| item.4).sum();
        let truncated = total_hits > cap;
        let hits: Vec<Value> = sorted
            .into_iter()
            .take(cap)
            .map(|(_, ord, node, text, count)| {
                json!({
                    "nodeId": node,
                    "nodeTitle": title.get(node.as_str()).copied().unwrap_or(""),
                    "ord": ord,
                    "text": text,
                    "matchCount": count,
                })
            })
            .collect();
        Ok(json!({
            "hits": hits,
            "totalHits": total_hits,
            "totalMatches": total_matches,
            "truncated": truncated,
        }))
    }

    /// Replace plain text across the selected chapters without corrupting HTML
    /// tags or TipTap JSON structure. Automatically snapshots each changed chapter
    /// before writing so the author can always roll back.
    pub fn replace_in_manuscript(
        &self,
        project_id: &str,
        find: &str,
        replace: &str,
        node_ids: &[String],
    ) -> Result<Value> {
        if find.is_empty() {
            return Err(crate::LibraryError::Message("查找内容不能为空".into()));
        }
        let mut seen = BTreeSet::new();
        let mut total_replacements = 0_usize;
        let mut chapters = Vec::new();
        let snap_label = format!(
            "替换「{}」→「{}」前",
            find.chars().take(12).collect::<String>(),
            replace.chars().take(12).collect::<String>()
        );
        for node_id in node_ids {
            if !seen.insert(node_id.clone()) {
                continue;
            }
            let node = self.require_node(project_id, node_id)?;
            let mut blocks = self.load_blocks(project_id, node_id)?;
            let mut chapter_count = 0_usize;
            for block in &mut blocks {
                if block.block_type == "note" {
                    continue;
                }
                chapter_count += replace_in_content(&mut block.content, find, replace);
            }
            if chapter_count == 0 {
                continue;
            }
            let _ = self.create_snapshot(project_id, node_id, "replace", &snap_label)?;
            let saved = self.save_blocks(project_id, node_id, blocks)?;
            total_replacements += chapter_count;
            chapters.push(json!({
                "nodeId": node_id,
                "nodeTitle": node.title,
                "replacements": chapter_count,
                "wordCount": saved.total_word_count,
            }));
        }
        Ok(json!({
            "totalReplacements": total_replacements,
            "chaptersChanged": chapters.len(),
            "chapters": chapters,
        }))
    }

    fn ordered_passages(
        &self,
        project_id: &str,
        rows: Vec<(String, i64, String)>,
        before: Option<&str>,
        limit: usize,
    ) -> Result<Vec<Value>> {
        let order = self.reading_order(project_id)?;
        let position: HashMap<&str, usize> = order
            .iter()
            .enumerate()
            .map(|(i, n)| (n.id.as_str(), i))
            .collect();
        let title: HashMap<&str, &str> = order
            .iter()
            .map(|n| (n.id.as_str(), n.title.as_str()))
            .collect();
        let cutoff = before
            .and_then(|b| position.get(b).copied())
            .unwrap_or(usize::MAX);
        let mut hits: Vec<_> = rows
            .into_iter()
            .filter_map(|(node, ord, text)| {
                let at = *position.get(node.as_str())?;
                (at < cutoff).then_some((at, ord, node, text))
            })
            .collect();
        hits.sort();
        let skip = hits.len().saturating_sub(limit);
        Ok(hits
            .into_iter()
            .skip(skip)
            .map(|(_, ord, node, text)| {
                json!({"nodeId": node, "nodeTitle": title.get(node.as_str()).copied().unwrap_or(""), "ord": ord, "text": text})
            })
            .collect())
    }
}

fn escape_html_text(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

/// Replace `find` with `replace` only in HTML text segments outside `<...>`.
fn replace_html_text(html: &str, find: &str, replace: &str) -> (String, usize) {
    let needle = escape_html_text(find);
    let replacement = escape_html_text(replace);
    if needle.is_empty() {
        return (html.to_string(), 0);
    }
    let mut out = String::with_capacity(html.len());
    let mut count = 0_usize;
    let mut in_tag = false;
    let mut text_start = 0_usize;
    for (idx, ch) in html.char_indices() {
        if !in_tag && ch == '<' {
            let segment = &html[text_start..idx];
            let c = segment.matches(&needle).count();
            if c > 0 {
                count += c;
                out.push_str(&segment.replace(&needle, &replacement));
            } else {
                out.push_str(segment);
            }
            in_tag = true;
            text_start = idx;
        } else if in_tag && ch == '>' {
            out.push_str(&html[text_start..=idx]);
            in_tag = false;
            text_start = idx + ch.len_utf8();
        }
    }
    if text_start < html.len() {
        let tail = &html[text_start..];
        if in_tag {
            out.push_str(tail);
        } else {
            let c = tail.matches(&needle).count();
            if c > 0 {
                count += c;
                out.push_str(&tail.replace(&needle, &replacement));
            } else {
                out.push_str(tail);
            }
        }
    }
    (out, count)
}

/// Replace plain text inside a block's HTML string or TipTap JSON tree.
fn replace_in_content(content: &mut Value, find: &str, replace: &str) -> usize {
    match content {
        Value::String(html) => {
            let (updated, count) = replace_html_text(html, find, replace);
            if count > 0 {
                *html = updated;
            }
            count
        }
        Value::Object(map) => {
            let mut total = 0;
            let is_text = map.get("type").and_then(Value::as_str) == Some("text");
            if is_text {
                if let Some(Value::String(text)) = map.get_mut("text") {
                    let c = text.matches(find).count();
                    if c > 0 {
                        *text = text.replace(find, replace);
                        total += c;
                    }
                }
            }
            if let Some(Value::Array(children)) = map.get_mut("content") {
                for child in children {
                    total += replace_in_content(child, find, replace);
                }
            }
            total
        }
        Value::Array(items) => items
            .iter_mut()
            .map(|item| replace_in_content(item, find, replace))
            .sum(),
        _ => 0,
    }
}

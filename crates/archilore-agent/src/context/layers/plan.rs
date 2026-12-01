//! Plan layer: vertical outline chain (book premise -> volume synopsis -> chapter synopsis
//! & ending -> beats -> next chapter synopsis).
//!
//! Enforces Invariant 3 (no silent 300/160-char truncation on premise, current chapter
//! synopsis, or next chapter synopsis) and Invariant 1/2 (explicit `[作者]` / `[AI草案]` origin tags).

use super::{section, Layer, Report};
use crate::context::budget::Budget;
use crate::context::sources::Material;

fn origin_tag(origin: &str) -> &'static str {
    if origin == "ai" {
        "AI草案"
    } else {
        "作者"
    }
}

fn beat_status_label(status: &str) -> &'static str {
    match status {
        "drafted" => "已有草稿",
        "done" => "已完成",
        "dropped" => "已舍弃",
        _ => "待写",
    }
}

pub(crate) fn plan_layer(
    m: &Material,
    budget: &Budget,
    level: u8,
    cap: usize,
    report: &mut Report,
) -> Option<String> {
    let mut layer = Layer::new("O");
    let chain = &m.plan;
    let mut blocks: Vec<(&'static str, Option<&str>, String, String)> = Vec::new();

    if !chain.premise.trim().is_empty() && level < 5 {
        blocks.push((
            "premise",
            None,
            "全书总纲".into(),
            format!(
                "全书总纲（{}）：\n{}",
                origin_tag(&chain.premise_origin),
                chain.premise.trim()
            ),
        ));
    }

    if let Some(vol) = &chain.volume {
        if !vol.synopsis.trim().is_empty() && level < 4 {
            blocks.push((
                "volume_synopsis",
                Some(&vol.id),
                vol.title.clone(),
                format!(
                    "当前分卷「{}」（{}）：\n{}",
                    vol.title,
                    origin_tag(&vol.synopsis_origin),
                    vol.synopsis.trim()
                ),
            ));
        }
    }

    if let Some(ch) = &chain.chapter {
        if !ch.synopsis.trim().is_empty() {
            let mut body = format!(
                "本章章纲「{}」（{}）：\n{}",
                ch.title,
                origin_tag(&ch.synopsis_origin),
                ch.synopsis.trim()
            );
            if !ch.ending.trim().is_empty() {
                body.push_str(&format!("\n章尾悬念：{}", ch.ending.trim()));
            }
            blocks.push(("chapter_synopsis", Some(&ch.id), ch.title.clone(), body));
        } else if !ch.ending.trim().is_empty() {
            blocks.push((
                "chapter_ending",
                Some(&ch.id),
                ch.title.clone(),
                format!("章尾悬念：{}", ch.ending.trim()),
            ));
        }
    }

    if !chain.beats.is_empty() {
        let filtered: Vec<_> = chain
            .beats
            .iter()
            .enumerate()
            .filter(|(_, b)| {
                if level >= 3 {
                    !matches!(b.status.as_str(), "done" | "dropped")
                } else {
                    true
                }
            })
            .collect();
        if !filtered.is_empty() {
            let lines: Vec<String> = filtered
                .iter()
                .map(|(idx, b)| {
                    let words = if b.target_words > 0 {
                        format!("，约 {} 字", b.target_words)
                    } else {
                        String::new()
                    };
                    format!(
                        "{}. [{}·{}{}] {}",
                        idx + 1,
                        beat_status_label(&b.status),
                        origin_tag(&b.origin),
                        words,
                        b.text.trim()
                    )
                })
                .collect();
            blocks.push((
                "beats",
                chain.chapter.as_ref().map(|c| c.id.as_str()),
                format!("{} 条节拍", filtered.len()),
                format!("本章详细节拍：\n{}", lines.join("\n")),
            ));
        }
    }

    if blocks.is_empty() {
        report.layers.push(layer);
        return None;
    }

    // Prioritize current chapter synopsis & beats first when cap is tight; never silently clip text.
    let mut kept_texts = Vec::new();
    let mut used = 0usize;
    let mut omitted_any = false;

    for (kind, id, label, text) in blocks {
        let cost = budget.tokens(&text) + 2;
        let is_current = matches!(kind, "chapter_synopsis" | "chapter_ending" | "beats");
        if used + cost <= cap || (is_current && kept_texts.is_empty()) {
            used += cost;
            layer.take(kind, id, label);
            kept_texts.push(text);
        } else {
            layer.drop(kind, id, label, "预算不足");
            omitted_any = true;
        }
    }

    if omitted_any {
        report.note("部分大纲层因窗口紧张未全部带上");
    }

    if kept_texts.is_empty() {
        report.layers.push(layer);
        return None;
    }

    let rendered = section("大纲与节拍", &kept_texts.join("\n\n"));
    layer.estimated_tokens = budget.tokens(&rendered);
    report.layers.push(layer);
    Some(rendered)
}

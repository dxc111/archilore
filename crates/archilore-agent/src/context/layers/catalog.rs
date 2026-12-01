//! D: lore catalog and on-demand writing technique catalog.

use super::{section, Layer, Report};
use crate::context::budget::Budget;
use crate::context::render;
use crate::context::sources::Material;
use serde_json::Value;

/// Packs the model may read with `use_skill`, listed in the catalog.
pub(crate) fn skill_catalog(m: &Material, tools: bool, layer: &mut Layer) -> Option<String> {
    if !tools {
        return None;
    }
    let lines: Vec<String> = m
        .skills
        .iter()
        .filter(|(_, mode)| mode != "always")
        .map(|(skill, _)| {
            layer.take("skill", None, skill.name.clone());
            format!("- {}：{}", skill.name, skill.description)
        })
        .collect();
    (!lines.is_empty()).then(|| {
        section(
            "可用的写作技法（需要时用 use_skill 读取）",
            &lines.join("\n"),
        )
    })
}

/// D: one line per character and place, so the model knows what exists.
pub(crate) fn catalog(
    m: &Material,
    budget: &Budget,
    cap: usize,
    tools: bool,
    report: &mut Report,
) -> Option<String> {
    if m.characters.is_empty() && m.locations.is_empty() && m.entries.is_empty() {
        return None;
    }
    let mut layer = Layer::new("D");
    let entries: Vec<(&'static str, &Value, bool)> = m
        .characters
        .iter()
        .map(|c| {
            (
                "character",
                c,
                m.recent_ids.contains(c["id"].as_str().unwrap_or("")),
            )
        })
        .chain(m.locations.iter().map(|l| ("location", l, false)))
        .chain(m.entries.iter().map(|e| ("entry", e, false)))
        .collect();
    let line = |kind: &str, v: &Value| match kind {
        "character" => render::character_line(v),
        "location" => render::location_line(v),
        _ => render::entry_line(v),
    };
    let full: Vec<String> = entries.iter().map(|(k, v, _)| line(k, v)).collect();
    let full_cost: usize = full.iter().map(|l| budget.tokens(l) + 1).sum();
    let chosen: Vec<usize> = if full_cost <= cap {
        (0..entries.len()).collect()
    } else {
        let mut first: Vec<usize> = (0..entries.len()).filter(|&i| entries[i].2).collect();
        first.extend((0..entries.len()).filter(|&i| !entries[i].2));
        let mut used = 0;
        first
            .into_iter()
            .filter(|&i| {
                let cost = budget.tokens(&full[i]) + 1;
                (used + cost <= cap).then(|| used += cost).is_some()
            })
            .collect::<Vec<_>>()
    };
    let mut chosen_sorted = chosen.clone();
    chosen_sorted.sort();
    let mut lines = Vec::new();
    for (i, (kind, v, _)) in entries.iter().enumerate() {
        let name = v["name"].as_str().unwrap_or("");
        if chosen_sorted.binary_search(&i).is_ok() {
            lines.push(full[i].clone());
            layer.take(kind, v["id"].as_str(), name);
        } else {
            layer.drop(kind, v["id"].as_str(), name, "目录已满");
        }
    }
    let missing = entries.len() - chosen_sorted.len();
    if missing > 0 {
        lines.push(if tools {
            format!("另有 {missing} 条未列出，可用 get_lore 按名字查。")
        } else {
            format!("另有 {missing} 条未列出。")
        });
    }
    let text = section("设定目录", &lines.join("\n"));
    layer.estimated_tokens = budget.tokens(&text);
    report.layers.push(layer);
    Some(text)
}

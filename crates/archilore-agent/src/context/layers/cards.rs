//! K: relevant lore cards (present cast, matched names, relations) and R: earlier passages.

use super::{detail_at, fill, section, Layer, Report};
use crate::context::budget::Budget;
use crate::context::clip;
use crate::context::render;
use crate::context::select::{self, Picked};
use crate::context::sources::Material;
use crate::jobs::Mode;
use archilore_library::Library;
use serde_json::{json, Value};

/// Earlier paragraphs that name the cast of this turn (R layer).
pub(crate) fn passages(lib: &Library, m: &Material, picked: &Picked) -> Vec<String> {
    let Some(node) = m.node() else {
        return Vec::new();
    };
    let subjects: Vec<(&str, &Value)> = picked
        .present_chars
        .iter()
        .chain(picked.matched_chars.iter())
        .map(|&i| ("character", &m.characters[i]))
        .chain(
            picked
                .matched_entries
                .iter()
                .map(|&i| ("entry", &m.entries[i])),
        )
        .take(6)
        .collect();
    let mut seen = std::collections::BTreeSet::new();
    let mut out = Vec::new();
    for (kind, item) in subjects {
        let Some(id) = item["id"].as_str() else {
            continue;
        };
        let found = lib
            .mention_passages(&node.project_id, kind, id, Some(&node.id), 2)
            .unwrap_or_default();
        for p in found {
            let key = (
                p["nodeId"].as_str().unwrap_or("").to_string(),
                p["ord"].as_i64().unwrap_or(0),
            );
            if seen.insert(key) {
                out.push(format!(
                    "- 「{}」{}",
                    p["nodeTitle"].as_str().unwrap_or(""),
                    clip(p["text"].as_str().unwrap_or(""), 160)
                ));
            }
        }
    }
    out
}

/// Tokens the present cards and the other named cards would take at this level.
pub(crate) fn card_demand(
    m: &Material,
    picked: &Picked,
    mode: Mode,
    looks: bool,
    budget: &Budget,
    level: u8,
) -> (usize, usize) {
    if level >= 5 {
        return (0, 0);
    }
    let detail = detail_at(level);
    let char_card = |i: usize| {
        budget.tokens(&render::character_card(
            &m.characters[i],
            detail,
            mode,
            looks,
            &select::relations_of(m, i),
        )) + 2
    };
    let loc_card = |i: usize| budget.tokens(&render::location_card(&m.locations[i], detail)) + 2;
    let entry_card = |i: usize| budget.tokens(&render::entry_card(&m.entries[i], detail)) + 2;
    let rule = |i: usize| {
        let (t, c) = &m.desk.auto_rules[i];
        budget.tokens(&format!("【规则】{t}：{c}")) + 2
    };
    let present = picked
        .present_chars
        .iter()
        .map(|&i| char_card(i))
        .sum::<usize>()
        + picked
            .present_locs
            .iter()
            .map(|&i| loc_card(i))
            .sum::<usize>()
        + picked
            .present_entries
            .iter()
            .map(|&i| entry_card(i))
            .sum::<usize>()
        + picked.rules.iter().map(|&i| rule(i)).sum::<usize>();
    let other = picked
        .matched_chars
        .iter()
        .map(|&i| char_card(i))
        .sum::<usize>()
        + picked
            .matched_locs
            .iter()
            .map(|&i| loc_card(i))
            .sum::<usize>()
        + picked
            .matched_entries
            .iter()
            .map(|&i| entry_card(i))
            .sum::<usize>()
        + picked
            .related_chars
            .iter()
            .map(|&i| budget.tokens(&render::character_line(&m.characters[i])) + 1)
            .sum::<usize>();
    let header = if present + other > 0 { 10 } else { 0 };
    (present + header, other)
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn cards(
    m: &Material,
    picked: &Picked,
    mode: Mode,
    looks: bool,
    budget: &Budget,
    level: u8,
    present_cap: usize,
    other_cap: usize,
    report: &mut Report,
) -> Option<String> {
    let mut layer = Layer::new("K");
    let detail = detail_at(level);
    if level >= 5 {
        if !picked.present_chars.is_empty() || !picked.matched_chars.is_empty() {
            report.note("这次没有带上人物档案");
        }
        return None;
    }
    let rule_names: Vec<Value> = m
        .desk
        .auto_rules
        .iter()
        .map(|(t, _)| json!({"name": t}))
        .collect();
    let mut out = Vec::new();
    let mut protected = false;
    let mut put =
        |list: Vec<(&'static str, &Value, String)>, cap: usize, layer: &mut Layer, what: &str| {
            let (kept, left) = fill(
                budget,
                cap,
                list.iter().map(|(_, _, t)| t.clone()).collect(),
            );
            if what == "在场人物和地点" && !left.is_empty() {
                protected = true;
            }
            for (i, (kind, v, _)) in list.iter().enumerate() {
                let name = v["name"].as_str().unwrap_or("");
                if left.contains(&i) {
                    layer.drop(kind, v["id"].as_str(), name, "预算");
                } else {
                    layer.take(kind, v["id"].as_str(), name);
                }
            }
            if !left.is_empty() {
                report.note(format!("{what}有 {} 条没带上", left.len()));
            }
            out.extend(kept);
        };
    let present: Vec<_> = picked
        .present_chars
        .iter()
        .map(|&i| {
            let c = &m.characters[i];
            (
                "character",
                c,
                render::character_card(c, detail, mode, looks, &select::relations_of(m, i)),
            )
        })
        .chain(picked.present_locs.iter().map(|&i| {
            let l = &m.locations[i];
            ("location", l, render::location_card(l, detail))
        }))
        .chain(picked.present_entries.iter().map(|&i| {
            let e = &m.entries[i];
            ("entry", e, render::entry_card(e, detail))
        }))
        .chain(picked.rules.iter().map(|&i| {
            let (t, c) = &m.desk.auto_rules[i];
            ("rule", &rule_names[i], format!("【规则】{t}：{c}"))
        }))
        .collect();
    put(present, present_cap, &mut layer, "在场人物和地点");
    if other_cap > 0 {
        let others: Vec<_> = picked
            .matched_chars
            .iter()
            .map(|&i| {
                let c = &m.characters[i];
                (
                    "character",
                    c,
                    render::character_card(c, detail, mode, looks, &select::relations_of(m, i)),
                )
            })
            .chain(picked.matched_locs.iter().map(|&i| {
                let l = &m.locations[i];
                ("location", l, render::location_card(l, detail))
            }))
            .chain(picked.related_chars.iter().map(|&i| {
                let c = &m.characters[i];
                ("character", c, render::character_line(c))
            }))
            .chain(picked.matched_entries.iter().map(|&i| {
                let e = &m.entries[i];
                ("entry", e, render::entry_card(e, detail))
            }))
            .collect();
        put(others, other_cap, &mut layer, "本轮提到的设定");
    } else if !picked.matched_chars.is_empty() || !picked.matched_locs.is_empty() {
        report.note("本轮提到的其他设定没带上档案，只在目录里");
        for &i in &picked.matched_chars {
            let c = &m.characters[i];
            layer.drop(
                "character",
                c["id"].as_str(),
                c["name"].as_str().unwrap_or(""),
                "精简",
            );
        }
    }
    if protected {
        report.protected_loss = true;
    }
    if out.is_empty() {
        report.layers.push(layer);
        return None;
    }
    let text = section("相关设定", &out.join("\n\n"));
    layer.estimated_tokens = budget.tokens(&text);
    report.layers.push(layer);
    Some(text)
}

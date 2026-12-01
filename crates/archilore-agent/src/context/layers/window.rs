//! P: scene card, prose around the cursor, next chapter, and open threads.

use super::{fill, section, Layer, Report};
use crate::context::budget::Budget;
use crate::context::packet::PacketInput;
use crate::context::select::Picked;
use crate::context::sources::Material;
use crate::context::{clip, fit, fit_latest};

#[allow(clippy::too_many_arguments)]
pub(crate) fn window(
    m: &Material,
    picked: &Picked,
    input: &PacketInput<'_>,
    budget: &Budget,
    level: u8,
    cap: usize,
    include_prose: bool,
    report: &mut Report,
) -> Vec<String> {
    let mut layer = Layer::new("P");
    let mut parts = Vec::new();
    let Some(node) = m.node() else {
        report.layers.push(layer);
        return parts;
    };
    let mut scene = vec![format!("标题：{}", node.title)];
    if !node.location.trim().is_empty() {
        let place = m
            .locations
            .iter()
            .find(|l| l["id"].as_str() == Some(node.location.as_str()))
            .and_then(|l| l["name"].as_str())
            .unwrap_or(node.location.as_str());
        scene.push(format!("地点：{place}"));
    }
    if !node.timeline.trim().is_empty() {
        scene.push(format!("故事内时间：{}", node.timeline.trim()));
    }
    if let Some(pov) = node
        .pov_character_id
        .as_deref()
        .and_then(|id| m.characters.iter().find(|c| c["id"].as_str() == Some(id)))
        .and_then(|c| c["name"].as_str())
    {
        scene.push(format!("视角人物：{pov}"));
    }
    for (label, value) in [
        ("这一场要推进", &node.goal),
        ("阻力", &node.conflict),
        ("结果", &node.outcome),
    ] {
        if !value.trim().is_empty() {
            scene.push(format!("{label}：{}", clip(value, 160)));
        }
    }
    if node.target_words > 0 {
        scene.push(format!("目标字数：约 {} 字", node.target_words));
    }
    let cast: Vec<&str> = picked
        .present_chars
        .iter()
        .filter_map(|&i| m.characters[i]["name"].as_str())
        .collect();
    if !cast.is_empty() {
        scene.push(format!("在场：{}", cast.join("、")));
    }
    if level < 4 && !node.notes.trim().is_empty() {
        scene.push(format!("作者备注：{}", clip(&node.notes, 200)));
    }
    let scene_text = section("当前章节", &scene.join("\n"));
    layer.take("scene", Some(&node.id), node.title.clone());
    let mut used = budget.tokens(&scene_text);
    parts.push(scene_text);

    if include_prose {
        if let Some(w) = &m.chapter {
            let factor = match level {
                0..=2 => 1.0,
                3 => 0.5,
                4 => 0.25,
                _ => 0.1,
            };
            let want = ((input.mode.prose_before() as f64 * factor) as usize).max(200);
            let room = cap.saturating_sub(used + 40);
            let after_room = if w.after.trim().is_empty() {
                0
            } else {
                (room / 6).min(300)
            };
            let before_tokens = room.saturating_sub(after_room).min(want);
            if !w.before.trim().is_empty() && before_tokens > 0 {
                let before = fit_latest(&w.before, before_tokens);
                if before_tokens < want && before.chars().count() < w.before.chars().count() {
                    report.note("本章前文只带了光标前的一部分");
                }
                let text = section("本章已写（光标前）", before.trim_start());
                used += budget.tokens(&text);
                layer.take(
                    "prose_before",
                    Some(&node.id),
                    format!("{} 字", before.chars().count()),
                );
                parts.push(text);
            }
            if after_room > 0 {
                let after = fit(&w.after, after_room);
                if !after.trim().is_empty() {
                    let text = section("光标后", after.trim_end());
                    used += budget.tokens(&text);
                    layer.take(
                        "prose_after",
                        Some(&node.id),
                        format!("{} 字", after.chars().count()),
                    );
                    parts.push(text);
                }
            }
        }
    }
    if level < 5 {
        if let Some(next) = m.next_prose_node() {
            let mut line = next.title.to_string();
            if !next.synopsis.trim().is_empty() {
                let tag = if next.synopsis_origin == "ai" {
                    "（AI草案）"
                } else {
                    ""
                };
                line.push_str(&format!("{tag}：{}", next.synopsis.trim()));
            }
            let text = section("下一章", &line);
            if used + budget.tokens(&text) <= cap {
                used += budget.tokens(&text);
                layer.take("next", Some(&next.id), next.title.clone());
                parts.push(text);
            }
        }
        let threads: Vec<String> = m
            .threads
            .iter()
            .filter(|t| level < 4 || t.due)
            .take(8)
            .map(|t| {
                format!(
                    "- {}{}",
                    if t.due {
                        "【本章计划回收】"
                    } else {
                        ""
                    },
                    t.label
                )
            })
            .collect();
        if !threads.is_empty() {
            let (kept, left) = fill(budget, cap.saturating_sub(used), threads);
            if !kept.is_empty() {
                layer.take("threads", None, format!("{} 条", kept.len()));
                parts.push(section("未回收的线索", &kept.join("\n")));
            }
            if !left.is_empty() {
                report.note("未回收的线索没有全部带上");
            }
        }
    }
    layer.estimated_tokens = parts.iter().map(|p| budget.tokens(p)).sum();
    report.layers.push(layer);
    parts
}

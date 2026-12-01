//! Assemble the packet for one turn and degrade it level by level until it
//! fits (AI_DESIGN.md §4, §6.1).

use super::budget::Budget;
use super::layers::{
    book, cards, catalog, contract, conversation, memory, plan, scratch, section, task, window,
    Layer,
};
use super::packet::{Packet, PacketError, PacketInput, MAX_LEVEL};
use super::render::{self, Detail};
use super::select::{self, Picked};
use super::sources::{self, Material};
use super::{clip, fit_latest};
use crate::jobs::Mode;
use archilore_library::Library;
use serde_json::json;

/// Share of the input budget per layer at each level:
/// S1 book, D catalog, M0 memory, C conversation, K present cards,
/// K other cards, P manuscript window, R earlier passages.
const SHARES: [[f32; 8]; 6] = [
    [0.15, 0.06, 0.17, 0.19, 0.10, 0.06, 0.22, 0.05],
    [0.15, 0.03, 0.17, 0.19, 0.10, 0.00, 0.22, 0.03],
    [0.15, 0.03, 0.08, 0.18, 0.10, 0.00, 0.22, 0.00],
    [0.15, 0.02, 0.08, 0.12, 0.08, 0.00, 0.14, 0.00],
    [0.10, 0.00, 0.04, 0.08, 0.04, 0.00, 0.10, 0.00],
    [0.08, 0.00, 0.00, 0.00, 0.00, 0.00, 0.06, 0.00],
];

pub fn build_packet(
    lib: &Library,
    input: &PacketInput<'_>,
    budget: &Budget,
    start_level: u8,
) -> Result<Packet, PacketError> {
    build_packet_inner(lib, input, budget, start_level, true)
}

/// Assemble only the reference material (rules, memory, cards, earlier mentions,
/// scene card, open threads, next chapter) without packing the current chapter's
/// prose into `P`. Used by chapter-level checkers that send the prose separately.
pub fn build_reference_packet(
    lib: &Library,
    input: &PacketInput<'_>,
    budget: &Budget,
    start_level: u8,
) -> Result<Packet, PacketError> {
    build_packet_inner(lib, input, budget, start_level, false)
}

pub(crate) fn job_scope_key(lib: &Library, project_id: &str) -> String {
    if let Ok(Some(opened)) = lib.open_project(project_id) {
        if let Some(series_id) = opened.project.series_id.as_deref() {
            return format!("series_{series_id}");
        }
    }
    format!("project_{project_id}")
}

fn build_packet_inner(
    lib: &Library,
    input: &PacketInput<'_>,
    budget: &Budget,
    start_level: u8,
    include_prose: bool,
) -> Result<Packet, PacketError> {
    let scope_key = job_scope_key(lib, input.project_id);
    let data_root = Some(lib.data_root());
    let floor = task::mandatory_tokens(input, budget, data_root, Some(&scope_key));
    if floor > budget.input {
        return Err(PacketError::TooLarge {
            needed: floor,
            available: budget.input,
        });
    }
    let material = sources::gather(lib, input, budget)?;
    let session_summary = input
        .history
        .first()
        .and_then(|m| lib.get_session(&m.session_id).ok().flatten())
        .map(|s| s.context_summary.trim().to_string())
        .filter(|s| !s.is_empty());
    let source = matching_text(&material, input);
    let picked = select::pick(&material, &source, input.attached);
    let _ = lib.ensure_mentions_fresh(input.project_id);
    let earlier = cards::passages(lib, &material, &picked);
    let mut last = None;
    for level in start_level.min(MAX_LEVEL)..=MAX_LEVEL {
        let (packet, lost) = assemble(
            &material,
            &picked,
            input,
            budget,
            level,
            &source,
            &earlier,
            session_summary.as_deref(),
            include_prose,
            data_root,
            Some(&scope_key),
        );
        if packet.tokens <= budget.input && (!lost || level == MAX_LEVEL) {
            return Ok(packet);
        }
        last = Some(packet.tokens);
    }
    Err(PacketError::TooLarge {
        needed: last.unwrap_or(0),
        available: budget.input,
    })
}

/// Text the name matcher scans: request, selection, the prose near the
/// cursor and the last two messages.
fn matching_text(m: &Material, input: &PacketInput<'_>) -> String {
    let mut parts = vec![input.request.to_string()];
    if let Some(s) = input.selection {
        parts.push(s.to_string());
    }
    if let Some(w) = &m.chapter {
        parts.push(fit_latest(&w.before, 2000));
        parts.push(clip(&w.after, 400));
    }
    if let Some(tail) = input.draft_tail {
        parts.push(tail.to_string());
    }
    for msg in input
        .history
        .iter()
        .rev()
        .filter(|m| m.role != "tool")
        .take(2)
    {
        parts.push(fit_latest(&msg.content, 1500));
    }
    parts.join("\n")
}

/// Split `pool` among layers: each first gets what it needs up to its own
/// share, then what is left goes to layers in `priority` order.
fn allocate(pool: usize, demand: &[usize], share: &[usize], priority: &[usize]) -> Vec<usize> {
    let demand: Vec<usize> = demand
        .iter()
        .map(|d| if *d == 0 { 0 } else { d + d / 20 + 24 })
        .collect();
    let mut alloc: Vec<usize> = demand
        .iter()
        .zip(share)
        .map(|(d, s)| (*d).min(*s))
        .collect();
    let mut left = pool.saturating_sub(alloc.iter().sum());
    for &i in priority {
        if share[i] == 0 {
            continue;
        }
        let extra = demand[i].saturating_sub(alloc[i]).min(left);
        alloc[i] += extra;
        left -= extra;
    }
    alloc
}

#[allow(clippy::too_many_arguments)]
fn assemble(
    m: &Material,
    picked: &Picked,
    input: &PacketInput<'_>,
    budget: &Budget,
    level: u8,
    source: &str,
    earlier: &[String],
    session_summary: Option<&str>,
    include_prose: bool,
    data_root: Option<&std::path::Path>,
    scope_key: Option<&str>,
) -> (Packet, bool) {
    let shares = SHARES[level as usize];
    let share = |i: usize| (budget.input as f32 * shares[i]) as usize;
    let big = budget.input;
    let mut report = scratch();
    let reference = !include_prose;
    let looks = ["外貌", "长相", "外观", "穿着", "打扮", "模样"]
        .iter()
        .any(|w| input.request.contains(w));
    let all_cards_tokens: usize = m
        .characters
        .iter()
        .map(|c| {
            budget.tokens(&render::character_card(
                c,
                Detail::Full,
                Mode::Draft,
                false,
                &[],
            ))
        })
        .chain(
            m.locations
                .iter()
                .map(|l| budget.tokens(&render::location_card(l, Detail::Full))),
        )
        .chain(
            m.entries
                .iter()
                .map(|e| budget.tokens(&render::entry_card(e, Detail::Full))),
        )
        .sum();
    let prose_tokens: usize = m
        .previous_prose
        .as_ref()
        .map(|chapters| chapters.iter().map(|(_, t)| budget.tokens(t)).sum())
        .unwrap_or(0);
    let current_tokens = if include_prose {
        m.chapter.as_ref().map_or(0, |w| budget.tokens(&w.before))
    } else {
        0
    };
    let short = level <= 1
        && m.previous_prose.is_some()
        && prose_tokens + all_cards_tokens + current_tokens <= budget.input / 2;
    let ultra = !short
        && m.summaries
            .iter()
            .map(|s| budget.tokens(&s.text))
            .sum::<usize>()
            > share(2) * 3;
    let tokens_of = |text: &Option<String>| text.as_ref().map_or(0, |t| budget.tokens(t));

    // ---- system: S0 contract, S1 book, D catalog (or all cards), M0 memory.
    let demand_sys = [
        budget.tokens(&book::book(m, budget, level, big, source, &mut scratch())),
        if short {
            all_cards_tokens + 40
        } else if shares[1] > 0.0 {
            tokens_of(&catalog::catalog(
                m,
                budget,
                big,
                input.tools,
                &mut scratch(),
            ))
        } else {
            0
        },
        tokens_of(&memory::story_memory(
            m,
            budget,
            level,
            big,
            short,
            &mut scratch(),
        )),
    ];
    let share_sys = [
        share(0),
        if short { share(1) + share(5) } else { share(1) },
        share(2),
    ];
    let pool_sys = share_sys.iter().sum::<usize>();
    let alloc_sys = allocate(pool_sys, &demand_sys, &share_sys, &[0, 2, 1]);
    let mut system = Vec::new();
    if !reference {
        system.push(contract::contract(input.tools));
    }
    system.push(book::book(
        m,
        budget,
        level,
        alloc_sys[0],
        source,
        &mut report,
    ));
    if short {
        let mut layer = Layer::new("D");
        let mut short_cards = Vec::new();
        for (i, c) in m.characters.iter().enumerate() {
            let rel = select::relations_of(m, i);
            short_cards.push(render::character_card(
                c,
                Detail::Full,
                Mode::Draft,
                false,
                &rel,
            ));
            layer.take(
                "character",
                c["id"].as_str(),
                c["name"].as_str().unwrap_or(""),
            );
        }
        for l in &m.locations {
            short_cards.push(render::location_card(l, Detail::Full));
            layer.take(
                "location",
                l["id"].as_str(),
                l["name"].as_str().unwrap_or(""),
            );
        }
        for e in &m.entries {
            short_cards.push(render::entry_card(e, Detail::Full));
            layer.take("entry", e["id"].as_str(), e["name"].as_str().unwrap_or(""));
        }
        for (title, content) in &m.desk.auto_rules {
            short_cards.push(format!("【规则】{title}：{content}"));
            layer.take("rule", None, title.clone());
        }
        if !short_cards.is_empty() {
            let text = section("设定", &short_cards.join("\n\n"));
            layer.estimated_tokens = budget.tokens(&text);
            system.push(text);
        }
        report.layers.push(layer);
    } else if alloc_sys[1] > 0 {
        system.extend(catalog::catalog(
            m,
            budget,
            alloc_sys[1],
            input.tools,
            &mut report,
        ));
    } else if !m.characters.is_empty() || !m.locations.is_empty() {
        report.note("这次没有带上设定目录");
    }
    if level < 4 {
        let mut layer = Layer::new("D");
        if let Some(text) = catalog::skill_catalog(m, input.tools, &mut layer) {
            layer.estimated_tokens = budget.tokens(&text);
            system.push(text);
            report.layers.push(layer);
        }
    }
    system.extend(memory::story_memory(
        m,
        budget,
        level,
        alloc_sys[2],
        short,
        &mut report,
    ));
    let system = system.join("\n\n");

    // ---- volatile: what is left after the system and the task, filled in R17 order.
    let (task_text, task_overridden) = if reference {
        (String::new(), false)
    } else {
        task::task(input, data_root, scope_key)
    };
    let task_cost = if reference {
        0
    } else {
        budget.tokens(&task_text)
    };
    let plan_cap = (budget.input / 6).max(600);
    let plan_section = plan::plan_layer(m, budget, level, plan_cap, &mut report);
    let plan_section_cost = tokens_of(&plan_section);
    let plan_outline = if matches!(input.mode, Mode::Plan | Mode::Expand) && m.node_index.is_some()
    {
        memory::outline_overview(m, budget, share(2).max(400), &mut report)
    } else {
        None
    };
    let plan_outline_cost = tokens_of(&plan_outline);
    let short_looks_note = if short && looks {
        let lines: Vec<String> = m
            .characters
            .iter()
            .filter_map(|c| {
                let anchor = c["visualAnchorPrompt"].as_str().map(str::trim).unwrap_or("");
                (!anchor.is_empty()).then(|| {
                    format!(
                        "- {}：{}",
                        c["name"].as_str().unwrap_or(""),
                        clip(anchor, 200)
                    )
                })
            })
            .collect();
        (!lines.is_empty()).then(|| section("人物外观描述", &lines.join("\n")))
    } else {
        None
    };
    let short_looks_cost = tokens_of(&short_looks_note);
    let pool_vol = budget.input.saturating_sub(
        budget.tokens(&system)
            + task_cost
            + plan_section_cost
            + plan_outline_cost
            + short_looks_cost
            + 16,
    );
    let conversation_tokens = |turns: &[(String, String)]| {
        turns
            .iter()
            .map(|(_, c)| budget.tokens(c) + 4)
            .sum::<usize>()
    };
    let window_tokens =
        |parts: &[String]| parts.iter().map(|p| budget.tokens(p) + 1).sum::<usize>();
    let (present_demand, other_demand) = if short {
        (0, 0)
    } else {
        cards::card_demand(m, picked, input.mode, looks, budget, level)
    };
    let demand_vol = [
        window_tokens(&window::window(
            m,
            picked,
            input,
            budget,
            level,
            big,
            include_prose,
            &mut scratch(),
        )),
        present_demand,
        if shares[3] > 0.0 {
            conversation_tokens(&conversation::conversation(
                input.history,
                session_summary,
                budget,
                big,
                &mut scratch(),
            ))
        } else {
            0
        },
        other_demand,
        if short || shares[7] == 0.0 || earlier.is_empty() {
            0
        } else {
            earlier.iter().map(|l| budget.tokens(l) + 1).sum::<usize>() + 12
        },
    ];
    let share_vol = [share(6), share(4), share(3), share(5), share(7)];
    let alloc_vol = allocate(pool_vol, &demand_vol, &share_vol, &[0, 1, 2, 3, 4]);

    let history = if alloc_vol[2] > 0 {
        conversation::conversation(
            input.history,
            session_summary,
            budget,
            alloc_vol[2],
            &mut report,
        )
    } else {
        if input.history.iter().any(|m| m.role == "user") {
            report.note("这次没有带上此前的对话");
        }
        Vec::new()
    };
    let mut final_parts = Vec::new();
    if let Some(plan_text) = plan_section {
        final_parts.push(plan_text);
    }
    if let Some(outline) = plan_outline {
        final_parts.push(outline);
    }
    if let Some(looks_note) = short_looks_note {
        final_parts.push(looks_note);
    }
    if !short {
        final_parts.extend(cards::cards(
            m,
            picked,
            input.mode,
            looks,
            budget,
            level,
            alloc_vol[1],
            alloc_vol[3],
            &mut report,
        ));
        if alloc_vol[4] > 0 {
            let mut layer = Layer::new("R");
            let (kept, left) = super::layers::fill(
                budget,
                alloc_vol[4].saturating_sub(12),
                earlier.to_vec(),
            );
            if !kept.is_empty() {
                layer.take("passage", None, format!("{} 段", kept.len()));
                let text = section("前文提及", &kept.join("\n"));
                layer.estimated_tokens = budget.tokens(&text);
                final_parts.push(text);
            }
            if !left.is_empty() {
                layer.drop("passage", None, format!("{} 段", left.len()), "预算");
            }
            report.layers.push(layer);
        } else if !earlier.is_empty() && !short {
            report.note("这次没有带上前文里提到这些人物的段落");
        }
    }
    final_parts.extend(window::window(
        m,
        picked,
        input,
        budget,
        level,
        alloc_vol[0],
        include_prose,
        &mut report,
    ));
    if !reference {
        final_parts.push(task_text);
    }
    let final_user = final_parts.join("\n\n");

    let tokens =
        budget.tokens(&system) + conversation_tokens(&history) + budget.tokens(&final_user) + 8;
    if level > 0 {
        report.note(format!("材料较多，这次按第 {level} 级精简带入"));
    }
    let used_unsaved = m.chapter.as_ref().is_some_and(|w| w.used_unsaved);
    if used_unsaved {
        report.note("正文还没保存完，这次用了稿纸上的文字");
    }
    if !picked.ambiguous.is_empty() {
        report.note(format!(
            "这些名字被多条设定共用，没有自动带入：{}",
            picked.ambiguous.join("、")
        ));
    }
    let profile = if short {
        "short"
    } else if ultra {
        "ultra"
    } else {
        "long"
    };
    let provenance = json!({
        "profile": profile,
        "tier": budget.tier,
        "level": level,
        "mode": input.mode.as_str(),
        "jobPromptSource": if task_overridden { "author" } else { "builtin" },
        "layers": report.layers,
        "fetched": [],
        "skills": m.skills.iter().map(|(s, mode)| json!({"name": s.name, "mode": mode})).collect::<Vec<_>>(),
        "usedUnsavedText": used_unsaved,
        "estimatedInput": tokens,
        "ambiguousNames": picked.ambiguous,
    });
    let lost = report.protected_loss;
    (
        Packet {
            system,
            history,
            final_user,
            level,
            tokens,
            omissions: report.omissions,
            provenance,
        },
        lost,
    )
}

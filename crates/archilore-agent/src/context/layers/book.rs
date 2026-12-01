//! S1: the book itself, its style, rules, and always-on writing techniques.

use super::{fill, section, Layer, Report};
use crate::context::budget::Budget;
use crate::context::clip;
use crate::context::select;
use crate::context::sources::Material;
use crate::style::style_lines;

pub(crate) fn book(
    m: &Material,
    budget: &Budget,
    level: u8,
    cap: usize,
    source: &str,
    report: &mut Report,
) -> String {
    let desk = &m.desk;
    let mut layer = Layer::new("S1");
    let mut head = vec![];
    if !desk.project_name.is_empty() {
        head.push(format!("书名：{}", desk.project_name));
    }
    head.push(format!(
        "篇幅：{}",
        if desk.template == "short-story" {
            "短篇"
        } else {
            "长篇"
        }
    ));
    if !desk.premise.is_empty() {
        head.push(format!("简介：{}", clip(&desk.premise, 300)));
    }
    head.extend(style_lines(desk));
    let mut rules: Vec<(usize, &(String, String))> = desk.axioms.iter().enumerate().collect();
    if level >= 4 {
        let mut prioritized: Vec<_> = rules
            .iter()
            .copied()
            .filter(|(_, (title, content))| select::rule_matches(title, content, source))
            .collect();
        prioritized.extend(
            rules
                .iter()
                .copied()
                .filter(|(_, (title, content))| !select::rule_matches(title, content, source)),
        );
        rules = prioritized;
    }
    let head_text = head.join("\n");
    let lines: Vec<String> = rules
        .iter()
        .map(|(_, (title, content))| format!("- {title}：{content}"))
        .collect();
    let room = cap.saturating_sub(budget.tokens(&head_text));
    let (kept, left) = fill(budget, room, lines);
    for (_, (title, _)) in &rules {
        layer.take("rule", None, title.clone());
    }
    if !left.is_empty() {
        report.protected_loss = true;
        report.note(format!("这次没有带上全部规则，少了 {} 条", left.len()));
        for &i in &left {
            let title = &rules[i].1 .0;
            layer.included.retain(|item| &item.label != title);
            layer.drop("rule", None, title.clone(), "预算");
        }
    }
    let mut text = section("这本书", &head_text);
    let skill_text = always_skills(
        m,
        budget,
        cap.saturating_sub(budget.tokens(&head_text) + budget.tokens(&kept.join("\n"))),
        level,
        &mut layer,
        report,
    );
    if desk.axioms.is_empty() {
        text.push_str("\n\n这本书还没有启用的规则。不要编造已经生效的规则。");
    } else if !kept.is_empty() {
        text.push_str(&format!(
            "\n\n{}",
            section("规则（正文不得写反）", &kept.join("\n"))
        ));
    }
    if !skill_text.is_empty() {
        text.push_str(&format!("\n\n{skill_text}"));
    }
    layer.estimated_tokens = budget.tokens(&text);
    report.layers.push(layer);
    text
}

/// Strip a leading `# <name>` heading from a skill body so we do not emit a
/// duplicate heading right under `### <name>`.
pub(crate) fn strip_leading_heading<'a>(body: &'a str, name: &str) -> &'a str {
    let trimmed = body.trim_start();
    if let Some((first, rest)) = trimmed.split_once('\n') {
        let first_trimmed = first.trim();
        let heading = first_trimmed.trim_start_matches('#').trim();
        if first_trimmed.starts_with('#') && heading == name {
            return rest.trim_start();
        }
    }
    trimmed
}

/// Bodies of packs marked "always", within what S1 has left (§11).
fn always_skills(
    m: &Material,
    budget: &Budget,
    room: usize,
    level: u8,
    layer: &mut Layer,
    report: &mut Report,
) -> String {
    if level >= 4 {
        return String::new();
    }
    let mut used = 0;
    let mut parts = Vec::new();
    for (skill, mode) in m.skills.iter().filter(|(_, mode)| mode == "always") {
        let _ = mode;
        let body = strip_leading_heading(&skill.body, &skill.name);
        let part = format!("### {}\n{}", skill.name, body);
        let cost = budget.tokens(&part) + 2;
        if used + cost <= room {
            used += cost;
            layer.take("skill", None, skill.name.clone());
            parts.push(part);
        } else {
            layer.drop("skill", None, skill.name.clone(), "预算");
            report.note(format!("写作技法「{}」太长，这次没带上全文", skill.name));
        }
    }
    if parts.is_empty() {
        return String::new();
    }
    section("写作技法（写法参考）", &parts.join("\n\n"))
}

//! Compact text for cards and lines. Never raw database JSON.

use super::clip;
use super::packet::Mode;
use serde_json::Value;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Detail {
    Full,
    Reduced,
    Line,
}

fn text<'a>(v: &'a Value, key: &str) -> &'a str {
    v[key].as_str().map(str::trim).unwrap_or("")
}

fn list(v: &Value, key: &str) -> Vec<String> {
    v[key]
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|item| match item {
                    Value::String(s) => Some(s.trim().to_string()),
                    Value::Object(_) => {
                        let name = text(item, "name");
                        let desc = clip(text(item, "description"), 40);
                        match (name.is_empty(), desc.is_empty()) {
                            (true, _) => None,
                            (false, true) => Some(name.to_string()),
                            (false, false) => Some(format!("{name}（{desc}）")),
                        }
                    }
                    _ => None,
                })
                .filter(|s| !s.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

fn role(role: &str) -> &str {
    match role {
        "protagonist" => "主角",
        "antagonist" => "反派",
        "supporting" => "配角",
        "minor" => "次要人物",
        "narrator" => "叙述者",
        other => other,
    }
}

fn place_kind(kind: &str) -> &str {
    match kind {
        "landmark" => "地标",
        "interior" => "室内",
        "exterior" => "室外",
        "realm" => "区域",
        other => other,
    }
}

/// Flat `key：value` pairs of a JSON object, for state and voice notes.
fn pairs(v: &Value, limit: usize) -> String {
    match v {
        Value::Object(map) => clip(
            &map.iter()
                .filter_map(|(k, v)| match v {
                    Value::String(s) if !s.trim().is_empty() => Some(format!("{k} {}", s.trim())),
                    Value::Number(n) => Some(format!("{k} {n}")),
                    Value::Bool(true) => Some(k.clone()),
                    _ => None,
                })
                .collect::<Vec<_>>()
                .join("；"),
            limit,
        ),
        Value::String(s) => clip(s, limit),
        _ => String::new(),
    }
}

fn entry_kind(kind: &str) -> &str {
    match kind {
        "faction" => "势力",
        "item" => "物品",
        "term" => "术语",
        "power" => "力量体系",
        _ => "设定",
    }
}

pub(crate) fn entry_line(e: &Value) -> String {
    let mut line = format!("- {}｜{}", entry_kind(text(e, "kind")), text(e, "name"));
    let s = clip(text(e, "summary"), 30);
    if !s.is_empty() {
        line.push_str(&format!("｜{s}"));
    }
    line
}

pub(crate) fn entry_card(e: &Value, detail: Detail) -> String {
    if detail == Detail::Line {
        return entry_line(e);
    }
    let aliases = list(e, "aliases");
    let mut head = format!("【{}】{}", entry_kind(text(e, "kind")), text(e, "name"));
    if !aliases.is_empty() {
        head.push_str(&format!("（别名：{}）", aliases.join("、")));
    }
    let mut out = vec![head];
    let mut field = |label: &str, value: String| {
        if !value.trim().is_empty() {
            out.push(format!("{label}：{value}"));
        }
    };
    field("一句话", clip(text(e, "summary"), 120));
    if detail == Detail::Full {
        field("详情", clip(text(e, "body"), 240));
        field("要点", pairs(&e["fields"], 160));
    }
    field("状态（截至本章）", pairs(&e["currentState"], 120));
    out.join("\n")
}

pub(crate) fn character_line(c: &Value) -> String {
    let mut line = format!("- 人物｜{}", text(c, "name"));
    let r = role(text(c, "role"));
    if !r.is_empty() {
        line.push_str(&format!("｜{r}"));
    }
    let s = clip(text(c, "summary"), 30);
    if !s.is_empty() {
        line.push_str(&format!("｜{s}"));
    }
    line
}

pub(crate) fn location_line(l: &Value) -> String {
    let mut line = format!("- 地点｜{}", text(l, "name"));
    let s = clip(text(l, "summary"), 30);
    if !s.is_empty() {
        line.push_str(&format!("｜{s}"));
    }
    line
}

pub(crate) fn character_card(
    c: &Value,
    detail: Detail,
    mode: Mode,
    looks: bool,
    relations: &[String],
) -> String {
    if detail == Detail::Line {
        return character_line(c);
    }
    let mut out = vec![];
    let aliases = list(c, "aliases");
    let mut head = format!("【人物】{}", text(c, "name"));
    if !aliases.is_empty() {
        head.push_str(&format!("（别名：{}）", aliases.join("、")));
    }
    let r = role(text(c, "role"));
    if !r.is_empty() {
        head.push_str(&format!(" · {r}"));
    }
    out.push(head);
    let mut field = |label: &str, value: String| {
        if !value.trim().is_empty() {
            out.push(format!("{label}：{value}"));
        }
    };
    field("一句话", clip(text(c, "summary"), 120));
    let planning = mode.wants_background();
    if detail == Detail::Full {
        field("外貌", clip(text(c, "appearance"), 100));
        field("性格", list(c, "personality").join("、"));
        if planning {
            field("动机", clip(text(c, "motivation"), 120));
            field("弱点", list(c, "weaknesses").join("、"));
            field("来历", clip(text(c, "backstory"), 160));
        }
        field("能力", clip(&list(c, "abilities").join("；"), 160));
    }
    field("限制", clip(&list(c, "constraints").join("；"), 120));
    field("状态（截至本章）", pairs(&c["currentState"], 160));
    if detail == Detail::Full {
        field("说话", pairs(&c["voiceConfig"], 80));
    }
    if !relations.is_empty() {
        field("关系", relations.join("；"));
    }
    if looks {
        field("外观描述", clip(text(c, "visualAnchorPrompt"), 200));
    }
    out.join("\n")
}

pub(crate) fn location_card(l: &Value, detail: Detail) -> String {
    if detail == Detail::Line {
        return location_line(l);
    }
    let mut head = format!("【地点】{}", text(l, "name"));
    let k = place_kind(text(l, "type"));
    if !k.is_empty() {
        head.push_str(&format!(" · {k}"));
    }
    let mut out = vec![head];
    let mut field = |label: &str, value: String| {
        if !value.trim().is_empty() {
            out.push(format!("{label}：{value}"));
        }
    };
    field("一句话", clip(text(l, "summary"), 120));
    if detail == Detail::Full {
        field("描述", clip(text(l, "description"), 160));
        field("势力", list(l, "factions").join("、"));
    }
    field("此地规则", clip(&list(l, "rules").join("；"), 160));
    field("状态（截至本章）", pairs(&l["currentState"], 120));
    out.join("\n")
}

/// The first sentence of a summary, for the short form of 前情.
pub(crate) fn brief(summary: &str) -> String {
    let end = summary
        .char_indices()
        .find(|(_, ch)| matches!(ch, '。' | '！' | '？' | '\n'))
        .map(|(i, ch)| i + ch.len_utf8())
        .unwrap_or(summary.len());
    clip(&summary[..end], 60)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn cards_are_text_with_mode_filtered_fields() {
        let c = json!({"name":"林霜","aliases":["霜儿"],"role":"supporting","summary":"云州剑庐弟子","appearance":"青衣","visualAnchorPrompt":"blue robe","motivation":"查清师父之死","constraints":["不能离开云州"],"currentState":{},"createdAt":"1","updatedAt":"9"});
        let draft = character_card(
            &c,
            Detail::Full,
            Mode::Draft,
            false,
            &["与沈默：同门".into()],
        );
        assert!(draft.starts_with("【人物】林霜（别名：霜儿） · 配角"));
        assert!(draft.contains("外貌：青衣"));
        assert!(draft.contains("关系：与沈默：同门"));
        assert!(!draft.contains("动机"), "drafting skips background");
        assert!(!draft.contains("blue robe"), "looks only when asked");
        assert!(!draft.contains("updatedAt") && !draft.contains('{'));
        let plan = character_card(&c, Detail::Full, Mode::Plan, true, &[]);
        assert!(plan.contains("动机：查清师父之死"));
        assert!(plan.contains("外观描述：blue robe"));
        assert_eq!(
            character_card(&c, Detail::Line, Mode::Draft, false, &[]),
            "- 人物｜林霜｜配角｜云州剑庐弟子"
        );
    }

    #[test]
    fn brief_keeps_the_first_sentence() {
        assert_eq!(brief("林霜拿到钥匙。随后离开。"), "林霜拿到钥匙。");
    }
}

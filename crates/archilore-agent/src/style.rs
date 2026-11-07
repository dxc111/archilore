//! Writing style and enabled rules, assembled when a turn starts.
//!
//! A standalone book carries its own style. A book in a series uses the
//! series style; its point of view always stays with the book.

use archilore_library::Library;
use serde_json::Value;

#[derive(Debug, Clone)]
pub struct DeskStyle {
    pub project_name: String,
    /// The author's description of the book, used as its premise.
    pub premise: String,
    /// `novel` or `short-story`.
    pub template: String,
    pub pov: String,
    /// Empty means the author set no tone; none is imposed.
    pub tone: String,
    pub cadence: String,
    pub de_ai: String,
    pub banned: Vec<String>,
    pub custom: String,
    /// Enabled rules sent every turn: (title, content).
    pub axioms: Vec<(String, String)>,
    /// Enabled rules sent only when the turn mentions them.
    pub auto_rules: Vec<(String, String)>,
    /// Writing technique packs enabled for this book: (name, `always`|`auto`).
    /// A book in a series uses the series' list.
    pub skills: Vec<(String, String)>,
}

impl Default for DeskStyle {
    fn default() -> Self {
        Self {
            project_name: String::new(),
            premise: String::new(),
            template: "novel".into(),
            pov: "third_limited".into(),
            tone: String::new(),
            cadence: "balanced".into(),
            de_ai: "standard".into(),
            banned: vec![
                "嘴角勾起一抹弧度".into(),
                "深吸一口气".into(),
                "眼神中闪过一丝复杂".into(),
            ],
            custom: String::new(),
            axioms: Vec::new(),
            auto_rules: Vec::new(),
            skills: Vec::new(),
        }
    }
}

pub fn load_desk(library: &Library, project_id: &str) -> archilore_library::Result<DeskStyle> {
    let mut desk = DeskStyle::default();
    let opened = library
        .open_project(project_id)?
        .ok_or_else(|| archilore_library::LibraryError::Message("作品未找到".into()))?;
    desk.project_name = opened.project.name;
    desk.premise = opened.project.description.trim().to_string();
    desk.template = opened.project.template.clone();
    let series = match opened.project.series_id.as_deref() {
        Some(id) => library.list_series()?.into_iter().find(|row| row.id == id),
        None => None,
    };
    let project_style = opened.project.settings.get("writingStyle");
    let base_style = match &series {
        Some(row) => row.settings.get("writingStyle"),
        None => project_style,
    };
    apply_style(&mut desk, base_style, project_style);
    let skills = match &series {
        Some(row) => row.settings.get("skills"),
        None => opened.project.settings.get("skills"),
    };
    desk.skills = enabled_skills(skills);
    for axiom in opened.axioms.into_iter().filter(|item| item.enabled) {
        match axiom.context_mode.as_str() {
            "never" => {}
            "auto" => desk.auto_rules.push((axiom.title, axiom.content)),
            _ => desk.axioms.push((axiom.title, axiom.content)),
        }
    }
    Ok(desk)
}

fn apply_style(desk: &mut DeskStyle, base: Option<&Value>, project: Option<&Value>) {
    if let Some(style) = base {
        if let Some(tone) = text(style, "tone") {
            desk.tone = tone;
        }
        if let Some(cadence) = text(style, "cadence") {
            desk.cadence = cadence;
        }
        if let Some(rigor) = text(style, "deAiRigor") {
            desk.de_ai = rigor;
        }
        if let Some(custom) = style.get("customStylePrompt").and_then(|v| v.as_str()) {
            desk.custom = custom.trim().to_string();
        }
        if let Some(list) = style.get("bannedClichés").and_then(|v| v.as_array()) {
            let banned = list
                .iter()
                .filter_map(|item| item.as_str())
                .map(str::trim)
                .filter(|item| !item.is_empty())
                .map(str::to_string)
                .collect::<Vec<_>>();
            desk.banned = banned;
        }
        if let Some(pov) = text(style, "pov") {
            desk.pov = pov;
        }
    }
    if let Some(pov) = project.and_then(|style| text(style, "pov")) {
        desk.pov = pov;
    }
}

/// `[{name, mode}]` from settings; anything else is ignored.
pub fn enabled_skills(value: Option<&Value>) -> Vec<(String, String)> {
    value
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(|item| {
                    let name = item.get("name")?.as_str()?.trim().to_string();
                    let mode = match item.get("mode").and_then(Value::as_str) {
                        Some("always") => "always",
                        _ => "auto",
                    };
                    (!name.is_empty()).then(|| (name, mode.to_string()))
                })
                .collect()
        })
        .unwrap_or_default()
}

fn text(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(|item| item.as_str())
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(str::to_string)
}

/// Point of view as a direct instruction.
pub fn pov_line(pov: &str) -> &'static str {
    match pov {
        "first_person" => "第一人称，全文用「我」的所见所闻，不要改成他或她来叙述",
        "third_omniscient" => "第三人称全知，可以写各方所知，但不要突然改成「我」",
        _ => "第三人称限知，跟着一个人的感官走，不要写别人心里没说出口的话，也不要改成「我」",
    }
}

/// S1 style lines: point of view, tone, sentences, plain description,
/// banned phrases and the author's own notes. Rules are added by the packet.
pub fn style_lines(desk: &DeskStyle) -> Vec<String> {
    let cadence = match desk.cadence.as_str() {
        "literary_long" => "句子可以长一些，但不要堆套话",
        "short_impact" => "短句，单句大约十到二十个字",
        _ => "长短句交错",
    };
    let de_ai = match desk.de_ai.as_str() {
        "off" => "保持通顺",
        "strict" => "情绪只通过冷汗、咬牙、瞳孔和动作写出来，段末不要升华",
        _ => "用动作推进，不要写嘴角勾起弧度、深吸一口气",
    };
    let mut lines = vec![format!("人称：{}。", pov_line(&desk.pov))];
    if !desk.tone.is_empty() {
        lines.push(format!("语气：{}。", desk.tone));
    }
    lines.push(format!("句子：{cadence}。"));
    lines.push(format!("白描：{de_ai}。"));
    if !desk.banned.is_empty() {
        lines.push(format!("不要出现这些套话：{}。", desk.banned.join("、")));
    }
    if !desk.custom.is_empty() {
        lines.push(format!("作者附加的文风要求：{}", desk.custom));
    }
    lines
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn style_lines_follow_the_book_and_impose_no_genre() {
        let desk = DeskStyle {
            pov: "first_person".into(),
            ..DeskStyle::default()
        };
        let text = style_lines(&desk).join("\n");
        assert!(text.contains("第一人称"));
        assert!(!text.contains("语气"), "no default tone");
        assert!(!text.contains("强冲突"));
    }
}

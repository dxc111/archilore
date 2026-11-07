//! Writing style and enabled rules, assembled when a turn starts.
//!
//! A standalone book carries its own style. A book in a series uses the
//! series style; its point of view always stays with the book.

use archilore_library::Library;
use serde_json::Value;

#[derive(Debug, Clone)]
pub struct DeskStyle {
    pub project_name: String,
    pub pov: String,
    pub tone: String,
    pub cadence: String,
    pub de_ai: String,
    pub banned: Vec<String>,
    pub custom: String,
    pub axioms: Vec<(String, String)>,
    pub characters: Vec<(String, String)>,
}

impl Default for DeskStyle {
    fn default() -> Self {
        Self {
            project_name: String::new(),
            pov: "third_limited".into(),
            tone: "爽快果断，强冲突，情节张力充沛".into(),
            cadence: "short_impact".into(),
            de_ai: "strict".into(),
            banned: vec![
                "嘴角勾起一抹弧度".into(),
                "深吸一口气".into(),
                "眼神中闪过一丝复杂".into(),
            ],
            custom: String::new(),
            axioms: Vec::new(),
            characters: Vec::new(),
        }
    }
}

pub fn load_desk(library: &Library, project_id: &str) -> archilore_library::Result<DeskStyle> {
    let mut desk = DeskStyle::default();
    let opened = library
        .open_project(project_id)?
        .ok_or_else(|| archilore_library::LibraryError::Message("作品未找到".into()))?;
    desk.project_name = opened.project.name;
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
    for axiom in opened.axioms.into_iter().filter(|item| item.enabled) {
        let content = axiom.content;
        desk.axioms.push((axiom.title, content));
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

fn text(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(|item| item.as_str())
        .map(str::trim)
        .filter(|item| !item.is_empty())
        .map(str::to_string)
}

pub fn build_preamble(desk: &DeskStyle) -> String {
    let pov = match desk.pov.as_str() {
        "first_person" => "第一人称，全文用「我」的所见所闻，不要改成他或她来叙述",
        "third_omniscient" => "第三人称全知，可以写各方所知，但不要突然改成「我」",
        _ => "第三人称限知，跟着一个人的感官走，不要写别人心里没说出口的话，也不要改成「我」",
    };
    let cadence = match desk.cadence.as_str() {
        "literary_long" => "句子可以长一些，但不要堆套话",
        "balanced" => "长短句交错",
        _ => "短句，单句大约十到二十个字",
    };
    let de_ai = match desk.de_ai.as_str() {
        "off" => "保持通顺",
        "standard" => "用动作推进，不要写嘴角勾起弧度、深吸一口气",
        _ => "情绪只通过冷汗、咬牙、瞳孔和动作写出来，段末不要升华",
    };
    let mut lines = vec![
        "你是筑界的协同伴写。只写作者要的正文。".into(),
        "新人物、地点与伏笔先用工具出提议，作者采纳前不要声称已经写入作品。删除章节要先出确认卡；仅在作者明确要求时创建或修改大纲。".into(),
    ];
    if !desk.project_name.is_empty() {
        lines.push(format!("当前作品：{}", desk.project_name));
    }
    lines.push(format!("人称：{pov}。"));
    lines.push(format!("语气：{}。", desk.tone));
    lines.push(format!("句子：{cadence}。"));
    lines.push(format!("白描：{de_ai}。"));
    if !desk.banned.is_empty() {
        lines.push(format!("不要出现这些套话：{}。", desk.banned.join("、")));
    }
    if !desk.custom.is_empty() {
        lines.push(format!("作者附加的文风要求：{}", desk.custom));
    }
    if desk.axioms.is_empty() {
        lines.push("这本书还没有启用的规则。不要编造已经生效的规则。".into());
    } else {
        lines.push("已启用的规则，正文不得写反：".into());
        for (title, content) in &desk.axioms {
            lines.push(format!("- {title}：{content}"));
        }
    }
    if !desk.characters.is_empty() {
        lines.push("已有人物，同名的不要再提议成新人：".into());
        for (name, summary) in &desk.characters {
            if summary.is_empty() {
                lines.push(format!("- {name}"));
            } else {
                lines.push(format!("- {name}：{summary}"));
            }
        }
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn project_pov_and_axioms_stay_in_the_preamble() {
        let desk = DeskStyle {
            project_name: "雾港".into(),
            pov: "first_person".into(),
            axioms: vec![("灯不灭".into(), "港城的灯夜里不能全灭".into())],
            characters: vec![("林霜".into(), "调查员".into())],
            ..DeskStyle::default()
        };
        let text = build_preamble(&desk);
        assert!(text.contains("第一人称"));
        assert!(text.contains("雾港"));
        assert!(text.contains("灯不灭"));
        assert!(text.contains("林霜"));
        assert!(text.contains("不要声称已经写入"));
    }
}

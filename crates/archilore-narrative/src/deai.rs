//! Local manuscript cliché scan with UTF-16 offsets for the editor.

use regex::Regex;
use serde_json::{json, Value};

struct Rule {
    id: &'static str,
    pattern: &'static str,
    category: &'static str,
    explanation: &'static str,
    suggestion: &'static str,
}

const RULES: &[Rule] = &[
    Rule {
        id: "mouth-smile-cliche",
        pattern: "嘴角(?:不由得)?勾起(?:了)?(?:一抹|一丝)?(?:玩味的|冷冽的|玩味而冷酷的|不屑的)?弧度",
        category: "cliche",
        explanation: "高频陈腐面部套话，读起来发僵。",
        suggestion: "改为具体微动作，如冷笑一声、下颌微微扬起。",
    },
    Rule {
        id: "eye-flash-cliche",
        pattern: "(?:眼底|眼眸中|双眸中|眼中|眸中)(?:悄然)?闪过(?:了)?(?:一抹|一丝|一道)?(?:冷冽的|玩味的|复杂的|极其复杂的)?(?:惊讶|决绝|杀机|异色|玩味|复杂|冰冷|寒芒)",
        category: "cliche",
        explanation: "眼部套话，缺少看得见的反应。",
        suggestion: "改为瞳孔微缩、眉峰骤敛，或视线钉住对方。",
    },
    Rule {
        id: "telling-atmosphere-cliche",
        pattern: "空气中弥漫着(?:一股|浓郁的)?(?:压抑|肃杀|危险|紧张|诡异|凝重)的气息",
        category: "cliche",
        explanation: "用一句总结代替现场。",
        suggestion: "改为烛火、风和呼吸这类能摸到的东西。",
    },
    Rule {
        id: "telling-as-if-cliche",
        pattern: "仿佛在(?:诉说着|低语着|倾诉着)(?:什么|一段古老的故事|岁月的沧桑|过往的悲凉)",
        category: "cliche",
        explanation: "虚词把画面抽空了。",
        suggestion: "删掉虚词，写磨损、刀痕或风声。",
    },
    Rule {
        id: "abstract-feeling-cliche",
        pattern: "心中(?:不由得)?升起(?:了|出一股)?莫名的(?:寒意|悸动|警惕|恐惧|烦躁|不安)",
        category: "show_dont_tell",
        explanation: "直接宣布情绪。",
        suggestion: "改为后颈汗毛倒竖、后背沁出冷汗。",
    },
    Rule {
        id: "invisible-force-cliche",
        pattern: "无形的力量(?:在|正)?悄然(?:蔓延|扩散|涌动|席卷|爆发)",
        category: "over_adorned",
        explanation: "看不见受力的东西。",
        suggestion: "写尘土震落，或衣角被气浪扯动。",
    },
    Rule {
        id: "faint-aura-cliche",
        pattern: "周身(?:环绕|散发|笼罩)着(?:淡淡的|令人心悸的)?(?:威压|金光|寒气|杀气|光晕)",
        category: "over_adorned",
        explanation: "发光特效代替了重量。",
        suggestion: "写青石开裂，或空气被挤出轻响。",
    },
    Rule {
        id: "discursive-worth-mentioning",
        pattern: "(?:值得一提的是|不难看出|显而易见|总而言之|综上所述|毋庸置疑)",
        category: "discursive",
        explanation: "说明文口吻打断叙事。",
        suggestion: "删去，直接写事实或台词。",
    },
    Rule {
        id: "discursive-little-did-they-know",
        pattern: "(?:殊不知|不得不说|不得不承认)",
        category: "discursive",
        explanation: "作者突然插嘴。",
        suggestion: "删去过渡词，让情节自己转。",
    },
    Rule {
        id: "moralizing-ending-cliche",
        pattern: "(?:这场|这次|此番|这一战|这一幕)[\\s\\S]{0,30}?(?:不仅|既)[\\s\\S]{0,40}?(?:更为|也为|拉开了|揭开了)[\\s\\S]{0,25}?(?:序幕|伏笔|篇章|序曲|隐患)",
        category: "moralizing",
        explanation: "段末作文式升华。",
        suggestion: "删掉总结句，停在动作或悬念上。",
    },
    Rule {
        id: "extreme-emotion-tell",
        pattern: "感到(?:了)?(?:极致的|前所未有的|难以言喻的)(?:愤怒|绝望|恐惧|悲伤|耻辱)",
        category: "show_dont_tell",
        explanation: "直接宣布情绪。",
        suggestion: "写咬紧后槽牙、指甲掐进掌心。",
    },
];

pub fn lint_de_ai(text: &str) -> Value {
    if text.trim().is_empty() {
        return json!({
            "totalIssues": 0,
            "aiTasteScore": 0,
            "issues": [],
            "summary": "文本为空，无套话检出。",
        });
    }
    let mut issues = Vec::new();
    for rule in RULES {
        let Ok(regex) = Regex::new(rule.pattern) else {
            continue;
        };
        for found in regex.find_iter(text) {
            issues.push(json!({
                "id": format!("{}-{}", rule.id, found.start()),
                "category": rule.category,
                "matchedText": found.as_str(),
                "index": text[..found.start()].encode_utf16().count(),
                "length": found.as_str().encode_utf16().count(),
                "explanation": rule.explanation,
                "suggestion": rule.suggestion,
            }));
        }
    }
    issues.sort_by_key(|issue| issue.get("index").and_then(|v| v.as_u64()).unwrap_or(0));
    let word_count = text.chars().count().max(200) as f64;
    let density = (issues.len() as f64 * 1000.0) / word_count;
    let score = (density * 18.0).round().clamp(0.0, 100.0) as i64;
    let summary = if issues.is_empty() {
        "未检出常见套话或段末升华。".into()
    } else {
        format!("共检出 {} 处。机械感指数：{score}/100。", issues.len())
    };
    json!({
        "totalIssues": issues.len(),
        "aiTasteScore": score,
        "issues": issues,
        "summary": summary,
    })
}

pub fn rewrite_de_ai(text: &str, style: &str) -> Value {
    let mut cleaned = text.to_string();
    let mut changes = Vec::new();
    let swaps = [
        (
            "嘴角(?:不由得)?勾起(?:了一抹|了一丝)?(?:玩味的|冷冽的|玩味而冷酷的|不屑的)?弧度",
            "冷哼了一声，下颌微抬",
            "移除嘴角弧度套话",
        ),
        (
            "空气中弥漫着(?:一股|浓郁的)?(?:压抑|肃杀|危险|紧张)的气息",
            "寒风刺骨，烛火剧烈摇曳",
            "去掉空气弥漫气息",
        ),
        (
            "心中(?:不由得)?升起(?:了|出一股)?莫名的(?:寒意|悸动|警惕|恐惧)",
            "后背蓦地沁出一层冷汗",
            "把抽象心理改成身体反应",
        ),
        (
            "(?:这场|这次|此番)[\\s\\S]{0,30}?(?:不仅|既)[\\s\\S]{0,40}?(?:更为|也为|拉开了|揭开了)[\\s\\S]{0,25}?(?:序幕|伏笔|篇章|序曲|隐患)[。！!]?",
            "",
            "斩断段末升华",
        ),
        (
            "(?:值得一提的是|不难看出|显而易见|殊不知|不得不说)[，,]",
            "",
            "去掉说明文过渡",
        ),
    ];
    for (pattern, replacement, note) in swaps {
        if let Ok(regex) = Regex::new(pattern) {
            if regex.is_match(&cleaned) {
                cleaned = regex.replace_all(&cleaned, replacement).into_owned();
                changes.push(note);
            }
        }
    }
    if changes.is_empty() {
        changes.push("已用本地规则看过，没有可替换的高频套话");
    }
    json!({
        "originalText": text,
        "polishedText": cleaned.trim(),
        "style": style,
        "changesSummary": changes,
    })
}

//! Local pacing scan from keyword density. Used when the author asks for a chapter read.

use serde_json::{json, Value};

const TENSION: &[&str] = &[
    "杀", "斩", "爆", "裂", "轰", "敌", "死", "逼", "刺", "战", "压制", "绝境", "危机", "围攻",
    "凶险", "生死", "偷袭", "崩塌", "杀意", "杀气",
];
const SUPPRESSION: &[&str] = &[
    "憋屈",
    "屈辱",
    "嘲笑",
    "不屑",
    "吐血",
    "重伤",
    "废柴",
    "逐出",
    "逼迫",
    "束手无策",
    "下跪",
    "蝼蚁",
    "欺凌",
    "绝望",
    "暗算",
    "封印",
];
const PAYOFF: &[&str] = &[
    "震碎",
    "秒杀",
    "目瞪口呆",
    "倒吸一口凉气",
    "逆转",
    "底牌",
    "破境",
    "斩杀",
    "打脸",
    "跪地求饶",
    "全场寂静",
    "不可置信",
    "反杀",
    "碾压",
];
const REWARD: &[&str] = &[
    "收获", "灵石", "丹药", "突破", "稳固", "声望", "宝物", "传承", "奖励", "清点",
];
const HOOKS: &[&str] = &[
    "究竟",
    "到底",
    "难道",
    "秘密",
    "真相",
    "明日",
    "下一次",
    "未完",
];

fn hits(text: &str, words: &[&str]) -> i64 {
    words
        .iter()
        .map(|word| text.matches(word).count() as i64)
        .sum()
}

pub fn evaluate_chapter(chapter_id: &str, chapter_title: &str, order: i64, text: &str) -> Value {
    let word_count = text.chars().count() as i64;
    if word_count < 100 {
        return json!({
            "chapterId": chapter_id,
            "chapterTitle": chapter_title,
            "order": order,
            "wordCount": word_count,
            "tension": 30,
            "suppression": 20,
            "payoff": 20,
            "reward": 20,
            "hook": 35,
            "flowScore": 25,
            "stage": "transitional",
            "keyEvents": ["本章字数较少，冲突还没展开"],
            "feedback": "篇幅偏短，冲突和情绪都还没蓄起来。",
        });
    }
    let factor = 1000.0 / (word_count.max(300) as f64);
    let tension = (25.0 + hits(text, TENSION) as f64 * factor * 6.0).clamp(10.0, 100.0) as i64;
    let suppression =
        (15.0 + hits(text, SUPPRESSION) as f64 * factor * 8.0).clamp(5.0, 100.0) as i64;
    let payoff = (20.0 + hits(text, PAYOFF) as f64 * factor * 7.0).clamp(10.0, 100.0) as i64;
    let reward = (15.0 + hits(text, REWARD) as f64 * factor * 7.0).clamp(10.0, 100.0) as i64;
    let tail: String = text
        .chars()
        .rev()
        .take(180)
        .collect::<String>()
        .chars()
        .rev()
        .collect();
    let hook_hits = hits(&tail, HOOKS);
    let questions = tail.matches('？').count() + tail.matches('?').count();
    let hook = (20 + hook_hits * 14 + questions as i64 * 10).clamp(10, 100);
    let flow = (tension as f64 * 0.2
        + suppression as f64 * 0.1
        + payoff as f64 * 0.35
        + reward as f64 * 0.15
        + hook as f64 * 0.2)
        .round()
        .clamp(10.0, 100.0) as i64;
    let stage = if payoff >= 65 || tension >= 75 {
        "climax"
    } else if reward >= 55 && payoff < 60 {
        "relief"
    } else if suppression >= 45 || tension >= 50 {
        "buildup"
    } else {
        "transitional"
    };
    let mut events = Vec::new();
    if suppression > 60 {
        events.push("主角被压着");
    }
    if tension > 70 {
        events.push("局势变紧");
    }
    if payoff > 65 {
        events.push("局面翻过来了");
    }
    if reward > 55 {
        events.push("有收获");
    }
    if hook > 70 {
        events.push("章末留了钩子");
    }
    if events.is_empty() {
        events.push("过渡和铺垫");
    }
    let feedback = if hook < 40 {
        "章末钩子偏弱，读者不一定会翻下一章。"
    } else if payoff < 30 && tension < 40 {
        "这一章比较平，冲突和回报都少。"
    } else {
        "节奏能读下去。对照曲线看哪一章突然掉下去。"
    };
    json!({
        "chapterId": chapter_id,
        "chapterTitle": chapter_title,
        "order": order,
        "wordCount": word_count,
        "tension": tension,
        "suppression": suppression,
        "payoff": payoff,
        "reward": reward,
        "hook": hook,
        "flowScore": flow,
        "stage": stage,
        "keyEvents": events,
        "feedback": feedback,
    })
}

//! Attention sinks and tool-result pruning. Pure, tested without a model.

#[derive(Debug, Clone)]
pub struct SinkLine {
    pub role: String,
    pub content: String,
}

pub fn estimate_tokens(text: &str) -> usize {
    let ascii = text.chars().filter(char::is_ascii).count();
    text.chars().count() - ascii + ascii.div_ceil(4)
}

pub(crate) fn fit(text: &str, budget: usize) -> String {
    let mut used = 0usize;
    text.chars()
        .take_while(|ch| {
            used += if ch.is_ascii() { 1 } else { 4 };
            used <= budget * 4
        })
        .collect()
}

pub(crate) fn fit_latest(text: &str, budget: usize) -> String {
    let reversed: String = text.chars().rev().collect();
    fit(&reversed, budget).chars().rev().collect()
}

pub struct TurnContext {
    pub preamble: String,
    pub prompt: String,
    pub omissions: Vec<String>,
    pub folded: String,
}

pub fn prepare_context(
    library: &archilore_library::Library,
    project: &str,
    node_id: Option<&str>,
    history: &[archilore_library::ChatMessage],
    current: &str,
    budget: usize,
) -> Result<TurnContext, String> {
    let mut omissions = Vec::new();
    let style = crate::style::load_desk(library, project).map_err(|e| e.to_string())?;
    let full_preamble = crate::style::build_preamble(&style);
    let preamble = fit(&full_preamble, budget / 3);
    if preamble != full_preamble {
        omissions.push("这次没有带上全部规则和文风附注".into());
    }
    let anchor = history
        .iter()
        .find(|m| m.role == "user")
        .map(|m| m.content.as_str())
        .unwrap_or("");
    let mut prompt = format!("【作者最初的诉求】\n{anchor}\n\n【本轮】\n{current}");
    let mut remaining =
        budget.saturating_sub(estimate_tokens(&preamble) + estimate_tokens(&prompt) + 100);
    if remaining == 0 {
        return Err("当前请求和首条创作诉求已超过所选模型的输入预算，请缩短本轮请求后重试".into());
    }
    let mut sections: Vec<(String, String)> = Vec::new();
    let people = library
        .list_characters(project)
        .map_err(|e| e.to_string())?;
    let locations = library.list_locations(project).map_err(|e| e.to_string())?;
    if let Some(id) = node_id {
        let node = library
            .require_node(project, id)
            .map_err(|e| e.to_string())?;
        let blocks = library
            .load_blocks(project, id)
            .map_err(|e| e.to_string())?;
        let mentioned: Vec<&str> = blocks
            .iter()
            .flat_map(|b| b.mentioned_character_ids.iter().map(String::as_str))
            .collect();
        let active: Vec<_> = people
            .iter()
            .filter(|p| {
                p["id"].as_str().is_some_and(|id| {
                    node.character_ids.iter().any(|n| n == id) || mentioned.contains(&id)
                })
            })
            .collect();
        let location: Vec<_> = locations
            .iter()
            .filter(|l| l["id"] == node.location || l["name"] == node.location)
            .collect();
        sections.push(("当前章节和在场档案".into(), serde_json::json!({"chapter": {"id":node.id,"title":node.title,"synopsis":node.synopsis,"location":node.location,"timeline":node.timeline},"characters":active,"locations":location}).to_string()));
        let tree = library.load_outline(project).map_err(|e| e.to_string())?;
        fn walk(nodes: &[archilore_library::OutlineNode], ids: &mut Vec<String>) {
            for n in nodes {
                ids.push(n.id.clone());
                walk(&n.children, ids);
            }
        }
        let mut order = Vec::new();
        walk(&tree.roots, &mut order);
        let before = order.iter().position(|n| n == id).unwrap_or(0);
        let mut previous = library
            .rolling_summaries(project)
            .map_err(|e| e.to_string())?;
        previous.retain(|s| {
            s["nodeId"]
                .as_str()
                .is_some_and(|id| order[..before].iter().any(|n| n == id))
        });
        previous.sort_by_key(|s| {
            std::cmp::Reverse(
                order
                    .iter()
                    .position(|id| s["nodeId"] == id.as_str())
                    .unwrap_or(0),
            )
        });
        if previous.len() > 5 {
            omissions.push("前情提要保留最近五章，更早章节未带入本轮".into());
            previous.truncate(5);
        }
        let mut previous_budget = budget / 5;
        let mut summaries = Vec::new();
        for item in previous {
            let line = format!(
                "{}：{}",
                item["nodeTitle"].as_str().unwrap_or(""),
                item["summary"].as_str().unwrap_or("")
            );
            let taken = fit(&line, previous_budget);
            if taken != line {
                omissions.push("前情提要有部分内容未带入本轮".into());
            }
            previous_budget = previous_budget.saturating_sub(estimate_tokens(&taken) + 10);
            if !taken.is_empty() {
                summaries.push(taken);
            }
        }
        summaries.reverse();
        sections.push(("前情提要".into(), summaries.join("\n")));
    }
    let tail_start = history.len().saturating_sub(4);
    let folded = history[..tail_start]
        .iter()
        .filter(|m| m.content != anchor)
        .map(|m| format!("- {}: {}", m.role, fit(&m.content, 80)))
        .collect::<Vec<_>>()
        .join("\n");
    let tail = history[tail_start..]
        .iter()
        .filter(|m| m.content != anchor)
        .map(|m| format!("{}: {}", m.role, m.content))
        .collect::<Vec<_>>()
        .join("\n");
    sections.insert(0, ("最近对话".into(), tail));
    sections.push(("此前协商摘要".into(), fit(&folded, 600)));
    if estimate_tokens(&folded) > 600 {
        omissions.push("较早的协商已折叠，部分细节未带入本轮".into());
    }
    sections.push((
        "人物与地点档案".into(),
        serde_json::json!({"characters":people,"locations":locations}).to_string(),
    ));
    sections.push((
        "人物关系".into(),
        serde_json::to_string(
            &library
                .list_relationships(project)
                .map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())?,
    ));
    sections.push(("已确认伏笔".into(), serde_json::json!({"foreshadowing":library.list_foreshadowing(project).map_err(|e|e.to_string())?,"hooks":library.list_hooks(project).map_err(|e|e.to_string())?}).to_string()));
    for (label, text) in sections {
        if text.is_empty() || text == "[]" {
            continue;
        }
        let cap = match label.as_str() {
            "最近对话" => budget / 4,
            "当前章节和在场档案" => budget / 5,
            _ => remaining,
        };
        let available = remaining.saturating_sub(30).min(cap);
        let taken = if label == "最近对话" {
            fit_latest(&text, available)
        } else {
            fit(&text, available)
        };
        if taken != text {
            omissions.push(format!("{label}有部分内容未带入本轮"));
        }
        if !taken.is_empty() {
            prompt.push_str(&format!("\n\n【{label}】\n{taken}"));
        }
        remaining = remaining.saturating_sub(estimate_tokens(&taken) + 30);
    }
    Ok(TurnContext {
        preamble,
        prompt,
        omissions,
        folded: fit(&folded, 600),
    })
}

/// Head anchor (first user line) + folded middle + tail window.
pub fn assemble_prompt(history: &[SinkLine], tail: usize, fresh_user: &str) -> String {
    let head = history
        .iter()
        .find(|m| m.role == "user")
        .map(|m| m.content.clone());
    let tail_n = tail.max(1);
    let tail_slice = if history.len() > tail_n {
        &history[history.len() - tail_n..]
    } else {
        history
    };
    let middle_end = history.len().saturating_sub(tail_slice.len());
    let middle = if middle_end > 1 {
        &history[1..middle_end]
    } else {
        &[]
    };

    let mut out = String::from("你是筑界的协同伴写者。先出提议，不擅自把新角色写入作品库。\n");
    if let Some(anchor) = head {
        out.push_str("\n【作者最初的诉求】\n");
        out.push_str(&anchor);
        out.push('\n');
    }
    if !middle.is_empty() {
        out.push_str("\n【此前共识】\n");
        for line in middle {
            let bullet: String = line.content.chars().take(80).collect();
            out.push_str(&format!("- {}: {bullet}\n", line.role));
        }
    }
    if !tail_slice.is_empty() {
        out.push_str("\n【最近对话】\n");
        for line in tail_slice {
            out.push_str(&format!("{}: {}\n", line.role, line.content));
        }
    }
    out.push_str("\n【本轮】\n");
    out.push_str(fresh_user);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_first_user_and_folds_middle() {
        let history: Vec<SinkLine> = (0..8)
            .map(|i| SinkLine {
                role: if i % 2 == 0 {
                    "user".into()
                } else {
                    "assistant".into()
                },
                content: format!("第{i}轮内容"),
            })
            .collect();
        let prompt = assemble_prompt(&history, 2, "继续写开篇");
        assert!(prompt.contains("【作者最初的诉求】"));
        assert!(prompt.contains("第0轮内容"));
        assert!(prompt.contains("【此前共识】"));
        assert!(prompt.contains("继续写开篇"));
    }
}

#[cfg(test)]
mod library_tests {
    use super::*;
    use serde_json::{from_value, json};
    #[test]
    fn real_library_supplies_active_scene_previous_memory_and_bounded_dialogue() {
        let dir = tempfile::tempdir().unwrap();
        let lib =
            archilore_library::Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
        let p = lib
            .create_project(
                from_value(json!({"name":"雾港","settings":{"writingStyle":{"pov":"first_person"}}}))
                    .unwrap(),
            )
            .unwrap();
        let first = lib
            .create_outline_node(
                from_value(json!({"projectId":p.id,"level":"chapter","title":"昨天"})).unwrap(),
            )
            .unwrap();
        let current = lib.create_outline_node(from_value(json!({"projectId":p.id,"level":"chapter","title":"今日","location":"旧客栈","timeline":"黄昏"})).unwrap()).unwrap();
        let person = lib
            .create_character(
                json!({"projectId":p.id,"name":"林霜","summary":"正在找信","aliases":["阿霜"]}),
            )
            .unwrap();
        lib.create_location(json!({"projectId":p.id,"name":"旧客栈","summary":"门前有灯"}))
            .unwrap();
        lib.update_outline_node(
            from_value(json!({"id":current.id,"characterIds":[person["id"]]})).unwrap(),
        )
        .unwrap();
        lib.save_chapter_digest(&p.id,&first.id,&json!({"summary":"昨日得到了铜钥匙","keyEvents":[],"characterStateChanges":[],"relationshipChanges":[]}),"hash").unwrap();
        lib.accept_foreshadowing(
            &p.id,
            &json!({"nodeId":first.id,"action":"plant","description":"未拆的信封"}),
        )
        .unwrap();
        let s = lib
            .create_session(from_value(json!({"projectId":p.id,"nodeId":current.id})).unwrap())
            .unwrap();
        let mut parent = None;
        for index in 0..10 {
            let content = if index == 0 {
                "首要诉求：寻找写信人".into()
            } else {
                format!("第{index}轮讨论")
            };
            let message = lib
                .append_message(
                    &s.id,
                    parent.as_deref(),
                    if index % 2 == 0 { "user" } else { "assistant" },
                    &content,
                    &json!({}),
                )
                .unwrap();
            parent = Some(message.id);
        }
        let history = lib.active_path(&s.id).unwrap();
        let context =
            prepare_context(&lib, &p.id, Some(&current.id), &history, "打开信封", 8192).unwrap();
        for text in [
            "首要诉求：寻找写信人",
            "林霜",
            "旧客栈",
            "昨日得到了铜钥匙",
            "未拆的信封",
            "第9轮讨论",
            "打开信封",
        ] {
            assert!(context.prompt.contains(text), "missing {text}");
        }
        assert!(!context.folded.is_empty());
        for i in 0..20 {
            lib.create_character(json!({"projectId":p.id,"name":format!("路人{i}"),"summary":"很长的人物经历。".repeat(100)})).unwrap();
        }
        let limited =
            prepare_context(&lib, &p.id, Some(&current.id), &history, "继续", 2400).unwrap();
        assert!(!limited.omissions.is_empty());
        assert!(estimate_tokens(&limited.preamble) + estimate_tokens(&limited.prompt) <= 2400);
        assert!(limited.prompt.contains("首要诉求：寻找写信人"));
        let mut long = history.clone();
        let len = long.len();
        long[len - 2].content = "长篇旧回复。".repeat(3000);
        long[len - 1].content = "最后修正：灯必须保持熄灭，不能点亮。".into();
        let limited = prepare_context(&lib, &p.id, None, &long, "继续", 2400).unwrap();
        assert!(limited
            .prompt
            .contains("最后修正：灯必须保持熄灭，不能点亮。"));
    }
}

use crate::{character_proposal, location_proposal, proposals::invalid, NarrativeError};
use archilore_library::Library;
use rig::{
    message::ToolName,
    tool::{DynamicTool, ToolExecutionError, ToolOutput},
};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

pub const COWRITE_TOOLS: &[(&str, &str)] = &[
    (
        "audit_lore",
        "按规则逐条做快速的规则式核对（不调用模型），返回可能写反的规则。只读。",
    ),
    (
        "propose_character",
        "提议人物并比对姓名与别名。不会写入作品库，须由作者采纳。",
    ),
    (
        "propose_location",
        "提议地点并比对已有地点。不会写入作品库，须由作者采纳。",
    ),
    (
        "propose_thread",
        "准备线索（伏笔）的埋设或回收确认卡；回收时填已有线索的 threadId。须由作者确认后保存。",
    ),
    (
        "propose_entry",
        "提议一条势力、物品、术语或力量体系设定，并比对已有名字与别名。须由作者采纳。",
    ),
    (
        "propose_state_change",
        "提议某个人物、地点或设定从某一章起的状态变化（如所在、境界、伤病、持有、已知）。须由作者确认。",
    ),
    (
        "search_manuscript",
        "在本书此前的正文里检索一句话或一个名字，返回出处章节与原段落。只读。",
    ),
    (
        "search_lore",
        "按名字、别名或简介检索人物、地点和设定条目，返回一句话列表。只读。",
    ),
    (
        "use_skill",
        "读取一个已启用的写作技法的全文。只读。",
    ),
    (
        "read_skill_file",
        "读取写作技法里附带的参考文件。只读。",
    ),
    (
        "get_state",
        "查某个人物、地点或设定截至某一章的状态，以及它的状态变化记录。只读。",
    ),
    (
        "get_lore",
        "按名字、别名或 id 查一条人物或地点的完整档案。只读。",
    ),
    (
        "read_chapter",
        "读取某一章的正文原文，可从指定位置开始，每次有字数上限。只读。",
    ),
    (
        "get_outline",
        "读取大纲：不带参数时返回各卷和未分卷章节；带 volumeId 时返回该卷的章节。只读。",
    ),
    (
        "propose_outline_change",
        "提议大纲改动：新建、修改一章或一卷，或批量新建章节。新章节放进某一卷时，parentId 用资料【大纲】里该卷标出的 id。须由作者采纳后才改大纲。",
    ),
    (
        "propose_beats",
        "提议某一章的详细节拍列表（每条是一句可直接起草的情节动作）。须由作者采纳后才写入节拍表。",
    ),
    (
        "propose_premise",
        "提议修改全书总纲。须由作者采纳后才生效。",
    ),
    (
        "propose_thread_touch",
        "提议记录某条线索在某一章的进展（埋设、推进、暗示、回收、放弃）。须由作者采纳后才写入。",
    ),
    ("delete_outline_node", "准备章节删除确认卡，不直接删除。"),
];

/// Read tools fetch long-tail material on demand (AI_DESIGN.md §7).
const READ_TOOLS: &[&str] = &[
    "get_lore",
    "read_chapter",
    "get_outline",
    "search_manuscript",
    "search_lore",
    "get_state",
    "use_skill",
    "read_skill_file",
];

/// How the tool set behaves this turn.
#[derive(Clone)]
pub struct ToolOptions {
    /// Characters the read tools may return in total this turn. When it runs
    /// out they answer with a notice instead, so tool results cannot grow
    /// the request past the window (§6.4).
    pub read_budget_chars: usize,
    /// Most characters one `read_chapter` call returns.
    pub chapter_page_chars: usize,
    /// The chapter being written: searches and states stop here.
    pub current_node: Option<String>,
    /// Session that proposals made this turn come from.
    pub session_id: Option<String>,
    /// Shared group id for all proposals emitted in this turn.
    pub group_id: Option<String>,
    /// Proposal source kind (`session`, `expand`, `reconcile`).
    pub source_kind: String,
    /// Tools this turn's mode may call; `None` allows all. The list sent to
    /// the model never changes (so the cached prefix stays), the policy is
    /// enforced when a tool runs.
    pub allowed: Option<Vec<String>>,
    /// Technique packs enabled for this book; `use_skill` reads only these.
    pub skills: Vec<String>,
}

impl Default for ToolOptions {
    fn default() -> Self {
        Self {
            read_budget_chars: 12_000,
            chapter_page_chars: 3_000,
            current_node: None,
            session_id: None,
            group_id: None,
            source_kind: "session".into(),
            allowed: None,
            skills: Vec::new(),
        }
    }
}

pub fn cowrite_tools(
    library: Arc<Library>,
    project_id: &str,
    model: Option<archilore_models::ModelConfig>,
    options: ToolOptions,
) -> Vec<DynamicTool> {
    let ledger = Arc::new(AtomicUsize::new(options.read_budget_chars));
    COWRITE_TOOLS
        .iter()
        .map(|&(name, description)| {
            let library = library.clone();
            let project = project_id.to_string();
            let model = model.clone();
            let ledger = ledger.clone();
            let options = options.clone();
            DynamicTool::new(
                ToolName::new(name).expect("static tool name"),
                description,
                parameters(name),
                move |args| {
                    let library = library.clone();
                    let project = project.clone();
                    let model = model.clone();
                    let ledger = ledger.clone();
                    let options = options.clone();
                    Box::pin(async move {
                        if let Some(allowed) = &options.allowed {
                            if !allowed.iter().any(|a| a == name) {
                                return Err(ToolExecutionError::invalid_args(format!(
                                    "这一轮的任务不使用 {name}，请直接完成作者的要求"
                                )));
                            }
                        }
                        let _ = &model;
                        let result = if READ_TOOLS.contains(&name) {
                            read(&library, &project, name, &args, &options)
                                .map(|value| charge(&ledger, value))
                        } else {
                            execute(&library, &project, name, args, &options)
                        };
                        result
                            .map(ToolOutput::json)
                            .map_err(|e| ToolExecutionError::invalid_args(e.to_string()))
                    })
                },
            )
        })
        .collect()
}

/// Spend the read budget; if the remaining budget can still hold a useful
/// portion of a large text/body payload, truncate gracefully instead of
/// discarding the entire result. Once it is too small, answer with a notice.
fn charge(ledger: &AtomicUsize, mut value: Value) -> Value {
    let size = value.to_string().chars().count();
    let taken = ledger.try_update(Ordering::SeqCst, Ordering::SeqCst, |left| {
        (left >= size).then(|| left - size)
    });
    if taken.is_ok() {
        return value;
    }
    let left = ledger.load(Ordering::SeqCst);
    if left >= 400 {
        if let Some(obj) = value.as_object_mut() {
            for field in ["text", "body"] {
                if let Some(original) = obj.get(field).and_then(Value::as_str).map(str::to_string) {
                    let orig_len = original.chars().count();
                    let overhead = size.saturating_sub(orig_len) + 120;
                    if left > overhead + 100 && orig_len > left - overhead {
                        let allowance = left - overhead;
                        let cut: String = original.chars().take(allowance).collect();
                        let cut_len = cut.chars().count();
                        obj.insert(field.into(), json!(cut));
                        obj.insert("truncated".into(), json!(true));
                        if field == "text" {
                            if let Some(start) = obj.get("start").and_then(Value::as_u64) {
                                obj.insert("end".into(), json!(start as usize + cut_len));
                                obj.insert("more".into(), json!(true));
                            }
                        }
                        obj.insert(
                            "notice".into(),
                            json!("本轮查阅额度已接近上限，已截取余量可容纳的部分。"),
                        );
                        let new_size = value.to_string().chars().count();
                        let _ = ledger.try_update(Ordering::SeqCst, Ordering::SeqCst, |cur| {
                            Some(cur.saturating_sub(new_size))
                        });
                        return value;
                    }
                }
            }
        }
    }
    ledger.store(0, Ordering::SeqCst);
    json!({"notice":"本轮查阅的材料已经够多，请根据已有资料直接回答，不要再调用查阅工具。"})
}

fn clip(text: &str, limit: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= limit {
        return text.to_string();
    }
    let mut out: String = text.chars().take(limit).collect();
    out.push('…');
    out
}

fn is_hidden(item: &Value) -> bool {
    item["contextMode"].as_str() == Some("never")
}

fn lore_names(item: &Value) -> Vec<String> {
    let mut names = vec![item["name"].as_str().unwrap_or("").trim().to_lowercase()];
    if let Some(aliases) = item["aliases"].as_array() {
        names.extend(
            aliases
                .iter()
                .filter_map(Value::as_str)
                .map(|a| a.trim().to_lowercase()),
        );
    }
    names.retain(|n| !n.is_empty());
    names
}

/// Drop bookkeeping fields the model does not need.
fn readable(mut item: Value) -> Value {
    if let Some(map) = item.as_object_mut() {
        for key in [
            "projectId",
            "createdAt",
            "updatedAt",
            "portraits",
            "relationships",
            "scope",
            "firstAppearanceNodeId",
        ] {
            map.remove(key);
        }
        map.retain(|_, v| match v {
            Value::String(s) => !s.trim().is_empty(),
            Value::Array(a) => !a.is_empty(),
            Value::Object(o) => !o.is_empty(),
            Value::Null => false,
            _ => true,
        });
    }
    item
}

fn read(
    lib: &Library,
    project: &str,
    name: &str,
    args: &Value,
    options: &ToolOptions,
) -> Result<Value, NarrativeError> {
    match name {
        "get_lore" => {
            let wanted = required(args, "name")?.to_lowercase();
            let characters = lib.list_characters(project).map_err(invalid)?;
            let locations = lib.list_locations(project).map_err(invalid)?;
            let lore = lib.list_entries(project).map_err(invalid)?;
            let entries = characters
                .into_iter()
                .map(|v| ("character", v))
                .chain(locations.into_iter().map(|v| ("location", v)))
                .chain(lore.into_iter().map(|v| ("entry", v)));
            let mut close = Vec::new();
            for (kind, item) in entries {
                if is_hidden(&item) {
                    continue;
                }
                let names = lore_names(&item);
                if item["id"].as_str() == Some(wanted.as_str()) || names.contains(&wanted) {
                    return Ok(json!({"kind": kind, "entry": readable(item)}));
                }
                if names
                    .iter()
                    .any(|n| n.contains(&wanted) || wanted.contains(n.as_str()))
                {
                    close.push(item["name"].clone());
                }
            }
            close.truncate(10);
            Ok(json!({"found": false, "similar": close}))
        }
        "use_skill" => {
            let name = required(args, "name")?;
            if !options.skills.iter().any(|s| s == name) {
                return Err(invalid(format!("这本书没有启用写作技法「{name}」")));
            }
            let skill = archilore_skills::get(lib.data_root(), name)
                .ok_or_else(|| invalid(format!("没有找到写作技法「{name}」")))?;
            Ok(
                json!({"name": skill.name, "description": skill.description, "body": skill.body, "files": skill.files}),
            )
        }
        "read_skill_file" => {
            let name = required(args, "name")?;
            if !options.skills.iter().any(|s| s == name) {
                return Err(invalid(format!("这本书没有启用写作技法「{name}」")));
            }
            let path = required(args, "path")?;
            let text = archilore_skills::read_file(lib.data_root(), name, path).map_err(invalid)?;
            Ok(json!({"name": name, "path": path, "text": clip(&text, options.chapter_page_chars)}))
        }
        "search_manuscript" => {
            let query = required(args, "query")?;
            let hits = lib
                .search_prose(project, query, options.current_node.as_deref(), 8)
                .map_err(invalid)?;
            let hits: Vec<Value> = hits
                .into_iter()
                .map(|h| json!({"chapter": h["nodeTitle"], "nodeId": h["nodeId"], "text": clip(h["text"].as_str().unwrap_or(""), 240)}))
                .collect();
            Ok(json!({"query": query, "found": hits.len(), "passages": hits}))
        }
        "search_lore" => {
            let query = required(args, "query")?.to_lowercase();
            let mut out = Vec::new();
            for (kind, list) in [
                ("character", lib.list_characters(project).map_err(invalid)?),
                ("location", lib.list_locations(project).map_err(invalid)?),
                ("entry", lib.list_entries(project).map_err(invalid)?),
            ] {
                for item in list {
                    if is_hidden(&item) {
                        continue;
                    }
                    let summary = item["summary"].as_str().unwrap_or("").to_string();
                    let hit = lore_names(&item).iter().any(|n| n.contains(&query))
                        || summary.to_lowercase().contains(&query);
                    if hit {
                        out.push(json!({"kind": kind, "name": item["name"], "summary": clip(&summary, 40)}));
                    }
                }
            }
            out.truncate(20);
            Ok(json!({"query": query, "results": out}))
        }
        "get_state" => {
            let subject = required(args, "subject")?;
            let (kind, found) = find_subject(lib, project, subject)?;
            let id = found["id"].as_str().unwrap_or("");
            let as_of = args
                .get("asOfNodeId")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .or_else(|| options.current_node.clone());
            let now = lib
                .state_as_of(project, kind, as_of.as_deref())
                .map_err(invalid)?
                .remove(id)
                .unwrap_or_default();
            let history: Vec<Value> = lib
                .list_states(project, kind, id)
                .map_err(invalid)?
                .into_iter()
                .map(|s| json!({"chapter": s["nodeTitle"], "aspect": s["aspect"], "value": s["value"]}))
                .collect();
            Ok(
                json!({"subject": found["name"], "kind": kind, "asOf": as_of, "state": now, "changes": history}),
            )
        }
        "read_chapter" => {
            let node = lib
                .require_node(project, required(args, "nodeId")?)
                .map_err(invalid)?;
            let text = lib.chapter_prose(project, &node.id).map_err(invalid)?;
            let total = text.chars().count();
            let start = args["start"].as_u64().unwrap_or(0) as usize;
            let page: String = text
                .chars()
                .skip(start)
                .take(options.chapter_page_chars)
                .collect();
            let end = (start + page.chars().count()).min(total);
            Ok(json!({
                "title": node.title,
                "totalChars": total,
                "start": start.min(total),
                "end": end,
                "more": end < total,
                "text": page,
            }))
        }
        "get_outline" => {
            let order = lib.reading_order(project).map_err(invalid)?;
            let entry = |n: &archilore_library::OutlineNode| json!({"id": n.id, "title": n.title, "level": n.level, "status": n.status, "synopsis": clip(&n.synopsis, 80), "wordCount": n.word_count});
            match args["volumeId"].as_str().filter(|s| !s.is_empty()) {
                Some(volume) => {
                    let parent = order
                        .iter()
                        .find(|n| n.id == volume)
                        .ok_or_else(|| invalid("分卷未找到"))?;
                    let chapters: Vec<_> = order
                        .iter()
                        .filter(|n| n.parent_id.as_deref() == Some(volume))
                        .take(200)
                        .map(entry)
                        .collect();
                    Ok(json!({"volume": entry(parent), "chapters": chapters}))
                }
                None => {
                    let volumes: Vec<_> = order
                        .iter()
                        .filter(|n| {
                            n.parent_id.is_none() && matches!(n.level.as_str(), "volume" | "part")
                        })
                        .map(|v| {
                            let mut item = entry(v);
                            item["chapterCount"] = json!(order
                                .iter()
                                .filter(|n| n.parent_id.as_deref() == Some(v.id.as_str()))
                                .count());
                            item
                        })
                        .collect();
                    let loose: Vec<_> = order
                        .iter()
                        .filter(|n| {
                            n.parent_id.is_none() && !matches!(n.level.as_str(), "volume" | "part")
                        })
                        .take(200)
                        .map(entry)
                        .collect();
                    Ok(json!({"volumes": volumes, "chapters": loose}))
                }
            }
        }
        _ => Err(invalid("未知工具")),
    }
}

fn parameters(name: &str) -> Value {
    let string = json!({"type":"string"});
    let strings = json!({"type":"array","items":{"type":"string"}});
    let nullable = json!({"type":["string","null"]});
    let node = json!({"title":string,"level":{"type":"string","enum":["volume","part","chapter","section","scene"]},"parentId":nullable,"synopsis":string,"ending":string,"goal":string,"conflict":string,"outcome":string,"order":{"type":"integer"}});
    let (properties, required) = match name {
        "audit_lore" => (json!({"text":string}), vec!["text"]),
        "propose_character" => (
            json!({"name":string,"aliases":strings,"role":{"type":"string","enum":["protagonist","antagonist","supporting","minor"]},"summary":string,"appearance":string,"visualAnchorPrompt":string,"personality":strings,"backstory":string,"motivation":string,"weaknesses":strings,"constraints":strings,"abilities":{"type":"array","items":{"type":"object","properties":{"name":string,"description":string},"required":["name"]}},"relationToActiveCharacters":{"type":"array","items":{"type":"object","properties":{"targetCharacterName":string,"relationType":string,"description":string},"required":["targetCharacterName","relationType"]}}}),
            vec!["name", "summary", "visualAnchorPrompt"],
        ),
        "propose_location" => (
            json!({"name":string,"type":{"type":"string","enum":["landmark","interior","exterior","realm"]},"summary":string,"description":string,"visualAnchorPrompt":string,"factions":strings,"rules":strings}),
            vec!["name", "summary", "visualAnchorPrompt"],
        ),
        "get_outline" => (json!({"volumeId":string}), vec![]),
        "propose_thread" => (
            json!({"nodeId":string,"action":{"type":"string","enum":["plant","payoff"]},"description":string,"threadId":string}),
            vec!["nodeId", "action", "description"],
        ),
        "propose_entry" => (
            json!({"kind":{"type":"string","enum":["faction","item","term","power","custom"]},"name":string,"aliases":strings,"summary":string,"body":string}),
            vec!["kind", "name"],
        ),
        "propose_state_change" => (
            json!({"subject":string,"aspect":string,"value":string,"nodeId":string,"evidence":string}),
            vec!["subject", "aspect", "value"],
        ),
        "search_manuscript" => (json!({"query":string}), vec!["query"]),
        "use_skill" => (json!({"name":string}), vec!["name"]),
        "read_skill_file" => (json!({"name":string,"path":string}), vec!["name", "path"]),
        "search_lore" => (json!({"query":string}), vec!["query"]),
        "get_state" => (
            json!({"subject":string,"asOfNodeId":string}),
            vec!["subject"],
        ),
        "get_lore" => (json!({"name":string}), vec!["name"]),
        "read_chapter" => (
            json!({"nodeId":string,"start":{"type":"integer","minimum":0}}),
            vec!["nodeId"],
        ),
        "propose_outline_change" => (
            json!({"op":{"type":"string","enum":["create","update","batch"]},"nodeId":string,"node":{"type":"object","properties":node,"additionalProperties":false},"parentId":nullable,"chapters":{"type":"array","minItems":1,"maxItems":50,"items":{"type":"object","properties":{"title":string,"synopsis":string,"ending":string,"goal":string},"required":["title"]}},"summary":string}),
            vec!["op"],
        ),
        "propose_beats" => (
            json!({"nodeId":string,"replace":{"type":"boolean"},"beats":{"type":"array","minItems":1,"maxItems":20,"items":{"type":"object","properties":{"text":string,"targetWords":{"type":"integer","minimum":0}},"required":["text"]}},"summary":string}),
            vec!["nodeId", "beats"],
        ),
        "propose_premise" => (
            json!({"premise":string,"summary":string}),
            vec!["premise"],
        ),
        "propose_thread_touch" => (
            json!({"threadId":string,"nodeId":string,"kind":{"type":"string","enum":["plant","advance","hint","resolve","drop"]},"note":string}),
            vec!["threadId", "nodeId", "kind"],
        ),
        "delete_outline_node" => (json!({"nodeId":string}), vec!["nodeId"]),
        _ => unreachable!(),
    };
    json!({"type":"object","properties":properties,"required":required,"additionalProperties":false})
}

fn required<'a>(args: &'a Value, key: &str) -> Result<&'a str, NarrativeError> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| invalid(format!("缺少有效的 {key}")))
}

fn execute(
    lib: &Library,
    project: &str,
    name: &str,
    args: Value,
    options: &ToolOptions,
) -> Result<Value, NarrativeError> {
    if !args.is_object() {
        return Err(invalid("工具参数必须是对象"));
    }
    match name {
        "audit_lore" => audit_lore(lib, project, required(&args, "text")?),
        "propose_character" => character_proposal(lib, project, args),
        "propose_location" => location_proposal(lib, project, args),
        "propose_thread" => {
            lib.require_node(project, required(&args, "nodeId")?)
                .map_err(invalid)?;
            let description = required(&args, "description")?.to_string();
            let action = required(&args, "action")?.to_string();
            if !["plant", "payoff"].contains(&action.as_str()) {
                return Err(invalid("无效的线索操作"));
            }
            let mut payload =
                json!({"nodeId": args["nodeId"], "action": action, "description": description});
            if action == "payoff" {
                let linked = required(&args, "threadId")?;
                let open = lib
                    .list_hooks(project)
                    .map_err(invalid)?
                    .into_iter()
                    .any(|h| {
                        h["id"] == linked
                            && !matches!(h["status"].as_str(), Some("resolved" | "abandoned"))
                    });
                if !open {
                    return Err(invalid("待回收的线索未找到或已回收"));
                }
                payload["linkedForeshadowId"] = json!(linked);
            }
            Ok(json!({"pending":true,"payload":payload}))
        }
        "propose_entry" => {
            let name = required(&args, "name")?.to_string();
            let kind = required(&args, "kind")?.to_string();
            if !archilore_library::ENTRY_KINDS.contains(&kind.as_str()) {
                return Err(invalid("条目类别无效"));
            }
            let existing = lib.find_entry_match(project, &args).map_err(invalid)?;
            if let Some(found) = existing {
                return Ok(
                    json!({"isNew": false, "existingMatch": {"id": found["id"], "name": found["name"], "kind": found["kind"]}}),
                );
            }
            if required(&args, "summary").is_err() {
                return Err(invalid("新条目需要一句话简介"));
            }
            let payload = json!({"kind": kind, "name": name, "aliases": args.get("aliases").cloned().unwrap_or(json!([])), "summary": args["summary"], "body": args.get("body").cloned().unwrap_or(json!(""))});
            let row = lib
                .create_proposal(
                    project,
                    "entry",
                    &payload,
                    "session",
                    options.session_id.as_deref(),
                    options.current_node.as_deref(),
                )
                .map_err(invalid)?;
            Ok(json!({"pending": true, "isNew": true, "proposalId": row["id"], "payload": payload}))
        }
        "propose_state_change" => {
            let subject = required(&args, "subject")?.to_string();
            let aspect = required(&args, "aspect")?.to_string();
            let value = required(&args, "value")?.to_string();
            let node = args
                .get("nodeId")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
                .or_else(|| options.current_node.clone())
                .ok_or_else(|| invalid("需要说明从哪一章起"))?;
            let node_row = lib.require_node(project, &node).map_err(invalid)?;
            let (kind, found) = find_subject(lib, project, &subject)?;
            let payload = json!({"subjectKind": kind, "subjectId": found["id"], "subjectName": found["name"], "nodeId": node, "nodeTitle": node_row.title, "aspect": aspect, "value": value, "evidence": args.get("evidence").cloned().unwrap_or(json!(""))});
            let row = lib
                .create_proposal(
                    project,
                    "state",
                    &payload,
                    "session",
                    options.session_id.as_deref(),
                    Some(&node),
                )
                .map_err(invalid)?;
            Ok(json!({"pending": true, "proposalId": row["id"], "payload": payload}))
        }
        "propose_outline_change" => {
            let op = required(&args, "op")?.to_string();
            // 模型没指定放进哪一卷时，默认放进作者正在写的这一章所在的卷；卡片上写明，采纳前看得到
            let default_parent = options
                .current_node
                .as_deref()
                .and_then(|id| lib.require_node(project, id).ok())
                .filter(|n| !matches!(n.level.as_str(), "volume" | "part"))
                .and_then(|n| n.parent_id)
                .and_then(|id| lib.require_node(project, &id).ok());
            let mut payload =
                json!({"op": op, "summary": args.get("summary").cloned().unwrap_or(json!(""))});
            let level_ok = |v: &Value| {
                v.get("level")
                    .and_then(Value::as_str)
                    .is_none_or(|l| ["volume", "part", "chapter", "section", "scene"].contains(&l))
            };
            match op.as_str() {
                "create" | "update" => {
                    let node = args
                        .get("node")
                        .filter(|n| n.is_object())
                        .cloned()
                        .ok_or_else(|| invalid("缺少章节内容"))?;
                    if !level_ok(&node) {
                        return Err(invalid("章节层级无效"));
                    }
                    if op == "create" && required(&node, "title").is_err() {
                        return Err(invalid("新章节需要标题"));
                    }
                    let mut base_hash: Option<String> = None;
                    if op == "update" {
                        let id = required(&args, "nodeId")?;
                        let current = lib.require_node(project, id).map_err(invalid)?;
                        payload["nodeId"] = json!(id);
                        payload["currentTitle"] = json!(current.title);
                        payload["currentSynopsis"] = json!(current.synopsis);
                        payload["currentEnding"] = json!(current.ending);
                        base_hash = Some(archilore_library::content_hash(&format!(
                            "{}\n{}\n{}",
                            current.title, current.synopsis, current.ending
                        )));
                    }
                    let mut node = node;
                    let is_chapter = node
                        .get("level")
                        .and_then(Value::as_str)
                        .is_none_or(|l| !matches!(l, "volume" | "part"));
                    if op == "create" && is_chapter && node.get("parentId").is_none_or(Value::is_null) {
                        if let Some(parent) = &default_parent {
                            node["parentId"] = json!(parent.id);
                        }
                    }
                    if let Some(parent) = node.get("parentId").and_then(Value::as_str) {
                        let parent = lib.require_node(project, parent).map_err(invalid)?;
                        payload["parentTitle"] = json!(parent.title);
                    }
                    payload["node"] = node;
                    let row = lib
                        .create_grouped_proposal(
                            project,
                            "outline_change",
                            &payload,
                            &options.source_kind,
                            options.session_id.as_deref(),
                            payload["nodeId"].as_str().or(options.current_node.as_deref()),
                            options.group_id.as_deref(),
                            base_hash.as_deref(),
                        )
                        .map_err(invalid)?;
                    return Ok(json!({"pending": true, "proposalId": row["id"], "payload": payload}));
                }
                "batch" => {
                    let chapters = args["chapters"]
                        .as_array()
                        .filter(|c| !c.is_empty() && c.len() <= 50)
                        .ok_or_else(|| invalid("每次可提议 1 至 50 章"))?;
                    for chapter in chapters {
                        required(chapter, "title")?;
                    }
                    let parent = match args.get("parentId").and_then(Value::as_str) {
                        Some(id) => Some(lib.require_node(project, id).map_err(invalid)?),
                        None => default_parent.clone(),
                    };
                    payload["chapters"] = json!(chapters);
                    payload["parentId"] = parent.as_ref().map(|p| json!(p.id)).unwrap_or(Value::Null);
                    if let Some(parent) = &parent {
                        payload["parentTitle"] = json!(parent.title);
                    }
                }
                _ => return Err(invalid("大纲改动只能是 create、update 或 batch")),
            }
            let row = lib
                .create_grouped_proposal(
                    project,
                    "outline_change",
                    &payload,
                    &options.source_kind,
                    options.session_id.as_deref(),
                    options.current_node.as_deref(),
                    options.group_id.as_deref(),
                    None,
                )
                .map_err(invalid)?;
            Ok(json!({"pending": true, "proposalId": row["id"], "payload": payload}))
        }
        "propose_beats" => {
            let node_id = required(&args, "nodeId")?;
            let node = lib.require_node(project, node_id).map_err(invalid)?;
            let beats = args["beats"]
                .as_array()
                .filter(|a| !a.is_empty() && a.len() <= 20)
                .ok_or_else(|| invalid("节拍数量需在 1 至 20 条之间"))?;
            let existing = lib.list_beats(project, node_id).map_err(invalid)?;
            let joined = existing
                .iter()
                .map(|b| b.text.as_str())
                .collect::<Vec<_>>()
                .join("\n");
            let base_hash = archilore_library::content_hash(&joined);
            let payload = json!({
                "nodeId": node_id,
                "nodeTitle": node.title,
                "replace": args["replace"].as_bool().unwrap_or(false),
                "beats": beats,
                "summary": args.get("summary").cloned().unwrap_or(json!("")),
            });
            let row = lib
                .create_grouped_proposal(
                    project,
                    "beats",
                    &payload,
                    &options.source_kind,
                    options.session_id.as_deref(),
                    Some(node_id),
                    options.group_id.as_deref(),
                    Some(&base_hash),
                )
                .map_err(invalid)?;
            Ok(json!({"pending": true, "proposalId": row["id"], "payload": payload}))
        }
        "propose_premise" => {
            let premise = required(&args, "premise")?;
            let current = lib
                .open_project(project)
                .map_err(invalid)?
                .map(|o| o.project.premise)
                .unwrap_or_default();
            let base_hash = archilore_library::content_hash(&current);
            let payload = json!({
                "premise": premise,
                "currentPremise": current,
                "summary": args.get("summary").cloned().unwrap_or(json!("")),
            });
            let row = lib
                .create_grouped_proposal(
                    project,
                    "premise",
                    &payload,
                    &options.source_kind,
                    options.session_id.as_deref(),
                    None,
                    options.group_id.as_deref(),
                    Some(&base_hash),
                )
                .map_err(invalid)?;
            Ok(json!({"pending": true, "proposalId": row["id"], "payload": payload}))
        }
        "propose_thread_touch" => {
            let thread_id = required(&args, "threadId")?;
            let node_id = required(&args, "nodeId")?;
            let kind = required(&args, "kind")?;
            if !archilore_library::TOUCH_KINDS.contains(&kind) {
                return Err(invalid("无效的线索动作"));
            }
            let node = lib.require_node(project, node_id).map_err(invalid)?;
            let note = args["note"].as_str().unwrap_or("").trim();
            let payload = json!({
                "threadId": thread_id,
                "nodeId": node_id,
                "nodeTitle": node.title,
                "kind": kind,
                "note": note,
            });
            let row = lib
                .create_grouped_proposal(
                    project,
                    "thread_touch",
                    &payload,
                    &options.source_kind,
                    options.session_id.as_deref(),
                    Some(node_id),
                    options.group_id.as_deref(),
                    None,
                )
                .map_err(invalid)?;
            Ok(json!({"pending": true, "proposalId": row["id"], "payload": payload}))
        }
        "delete_outline_node" => {
            let node = lib
                .require_node(project, required(&args, "nodeId")?)
                .map_err(invalid)?;
            Ok(json!({"pending":true,"payload":{"nodeId":node.id,"title":node.title}}))
        }
        _ => Err(invalid("未知工具")),
    }
}

pub fn audit_lore(lib: &Library, project: &str, text: &str) -> Result<Value, NarrativeError> {
    let mut violations = Vec::new();
    for axiom in lib
        .list_axioms(project)
        .map_err(invalid)?
        .iter()
        .filter(|a| a["enabled"] == true && !is_hidden(a))
    {
        let content = axiom["content"].as_str().unwrap_or("");
        let title = axiom["title"].as_str().unwrap_or("");
        if title.chars().count() >= 2
            && text.contains(title)
            && [
                "不可", "严禁", "禁止", "绝不", "不得", "无法", "守恒", "代价",
            ]
            .iter()
            .any(|w| content.contains(w))
            && ["打破", "无视", "强行", "违抗", "越过", "规避"]
                .iter()
                .any(|w| text.contains(w))
        {
            violations.push(json!({"type":"axiom","severity":"error","message":format!("正文可能违背“{title}”的约束，请核对。"),"rule":content,"suggestion":"补充代价、前置条件或修改相应情节。","relatedId":axiom["id"]}));
        }
    }
    Ok(
        json!({"passed":violations.is_empty(),"violations":violations,"usedFallback":true,"message":"已完成本地关键词核对，未进行模型语义审查"}),
    )
}

/// A character, place or entry this book can see, by name or alias.
fn find_subject(
    lib: &Library,
    project: &str,
    name: &str,
) -> Result<(&'static str, Value), NarrativeError> {
    let wanted = name.trim().to_lowercase();
    for (kind, list) in [
        ("character", lib.list_characters(project).map_err(invalid)?),
        ("location", lib.list_locations(project).map_err(invalid)?),
        ("entry", lib.list_entries(project).map_err(invalid)?),
    ] {
        if let Some(found) = list
            .into_iter()
            .find(|v| !is_hidden(v) && lore_names(v).contains(&wanted))
        {
            return Ok((kind, found));
        }
    }
    Err(invalid(format!(
        "没有找到「{name}」，可以先用 search_lore 查名字"
    )))
}

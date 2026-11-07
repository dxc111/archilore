use crate::{character_proposal, location_proposal, proposals::invalid, NarrativeError};
use archilore_library::{Library, OutlineNodeInput};
use rig::{
    message::ToolName,
    tool::{DynamicTool, ToolExecutionError, ToolOutput},
};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

pub const COWRITE_TOOLS: &[(&str, &str)] = &[
    ("audit_lore", "只读核对正文与当前作品的规则、人物约束。"),
    (
        "propose_character",
        "提议人物并比对姓名与别名。不会写入作品库，须由作者采纳。",
    ),
    (
        "propose_location",
        "提议地点并比对已有地点。不会写入作品库，须由作者采纳。",
    ),
    (
        "record_foreshadowing",
        "准备伏笔埋设或回收确认卡，须由作者确认后保存。",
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
        "create_outline_node",
        "按作者要求创建当前作品的分卷或章节。",
    ),
    (
        "update_outline_node",
        "按作者要求修改当前作品的章节标题、大纲或归属。",
    ),
    ("delete_outline_node", "准备章节删除确认卡，不直接删除。"),
    (
        "batch_create_chapters",
        "按作者要求在当前作品中批量创建章节。",
    ),
];

/// Read tools fetch long-tail material on demand (AI_DESIGN.md §7).
const READ_TOOLS: &[&str] = &["get_lore", "read_chapter", "get_outline"];

/// How the tool set behaves this turn.
#[derive(Clone)]
pub struct ToolOptions {
    /// Characters the read tools may return in total this turn. When it runs
    /// out they answer with a notice instead, so tool results cannot grow
    /// the request past the window (§6.4).
    pub read_budget_chars: usize,
    /// Most characters one `read_chapter` call returns.
    pub chapter_page_chars: usize,
}

impl Default for ToolOptions {
    fn default() -> Self {
        Self {
            read_budget_chars: 12_000,
            chapter_page_chars: 3_000,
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
                        let result = if name == "audit_lore" {
                            match required(&args, "text") {
                                Ok(text) => {
                                    audit_setting(&library, &project, text, model.as_ref()).await
                                }
                                Err(error) => Err(error),
                            }
                        } else if READ_TOOLS.contains(&name) {
                            read(&library, &project, name, &args, &options)
                                .map(|value| charge(&ledger, value))
                        } else {
                            execute(&library, &project, name, args)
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

/// Spend the read budget; once it is gone, answer with a notice.
fn charge(ledger: &AtomicUsize, value: Value) -> Value {
    let size = value.to_string().chars().count();
    let taken = ledger.try_update(Ordering::SeqCst, Ordering::SeqCst, |left| {
        (left >= size).then(|| left - size)
    });
    match taken {
        Ok(_) => value,
        Err(_) => {
            ledger.store(0, Ordering::SeqCst);
            json!({"notice":"本轮查阅的材料已经够多，请根据已有资料直接回答，不要再调用查阅工具。"})
        }
    }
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
            let entries = characters
                .into_iter()
                .map(|v| ("character", v))
                .chain(locations.into_iter().map(|v| ("location", v)));
            let mut close = Vec::new();
            for (kind, item) in entries {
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
    let node = json!({"title":string,"level":{"type":"string","enum":["volume","part","chapter","section","scene"]},"parentId":nullable,"synopsis":string,"status":{"type":"string","enum":["idea","outline","draft","revised","finalized"]},"order":{"type":"integer"}});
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
        "record_foreshadowing" => (
            json!({"nodeId":string,"action":{"type":"string","enum":["plant","payoff"]},"description":string,"linkedForeshadowId":string}),
            vec!["nodeId", "action", "description"],
        ),
        "get_outline" => (json!({"volumeId":string}), vec![]),
        "get_lore" => (json!({"name":string}), vec!["name"]),
        "read_chapter" => (
            json!({"nodeId":string,"start":{"type":"integer","minimum":0}}),
            vec!["nodeId"],
        ),
        "create_outline_node" => (node, vec!["title"]),
        "update_outline_node" => {
            let mut p = node;
            p["nodeId"] = string;
            (p, vec!["nodeId"])
        }
        "delete_outline_node" => (json!({"nodeId":string}), vec!["nodeId"]),
        "batch_create_chapters" => (
            json!({"parentId":nullable,"chapters":{"type":"array","minItems":1,"maxItems":50,"items":{"type":"object","properties":{"title":string,"synopsis":string},"required":["title"]}}}),
            vec!["chapters"],
        ),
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
    mut args: Value,
) -> Result<Value, NarrativeError> {
    if !args.is_object() {
        return Err(invalid("工具参数必须是对象"));
    }
    match name {
        "audit_lore" => audit_lore(lib, project, required(&args, "text")?),
        "propose_character" => character_proposal(lib, project, args),
        "propose_location" => location_proposal(lib, project, args),
        "record_foreshadowing" => {
            lib.require_node(project, required(&args, "nodeId")?)
                .map_err(invalid)?;
            required(&args, "description")?;
            let action = required(&args, "action")?;
            if !["plant", "payoff"].contains(&action) {
                return Err(invalid("无效的伏笔操作"));
            }
            if action == "payoff" {
                let linked = required(&args, "linkedForeshadowId")?;
                if !lib
                    .list_foreshadowing(project)
                    .map_err(invalid)?
                    .iter()
                    .any(|f| f["id"] == linked && f["type"] == "plant")
                {
                    return Err(invalid("待回收伏笔未找到"));
                }
            }
            Ok(json!({"pending":true,"payload":args}))
        }
        "create_outline_node" | "update_outline_node" => {
            if name == "update_outline_node" {
                let id = required(&args, "nodeId")?.to_string();
                lib.require_node(project, &id).map_err(invalid)?;
                args["id"] = json!(id);
            } else {
                required(&args, "title")?;
            }
            args["projectId"] = json!(project);
            if name == "create_outline_node" {
                args.as_object_mut().expect("object").remove("id");
            }
            if name == "create_outline_node" && args.get("level").is_none() {
                args["level"] = json!("chapter");
            }
            let data: OutlineNodeInput = serde_json::from_value(args).map_err(invalid)?;
            if let Some(status) = &data.status {
                if !["idea", "outline", "draft", "revised", "finalized"].contains(&status.as_str())
                {
                    return Err(invalid("章节状态无效"));
                }
            }
            if let Some(level) = &data.level {
                if !["volume", "part", "chapter", "section", "scene"].contains(&level.as_str()) {
                    return Err(invalid("章节层级无效"));
                }
            }
            serde_json::to_value(
                if name == "create_outline_node" {
                    lib.create_outline_node(data)
                } else {
                    lib.update_outline_node(data)
                }
                .map_err(invalid)?,
            )
            .map_err(invalid)
        }
        "delete_outline_node" => {
            let node = lib
                .require_node(project, required(&args, "nodeId")?)
                .map_err(invalid)?;
            Ok(json!({"pending":true,"payload":{"nodeId":node.id,"title":node.title}}))
        }
        "batch_create_chapters" => {
            let chapters = args["chapters"]
                .as_array()
                .ok_or_else(|| invalid("章节列表无效"))?;
            if chapters.is_empty() || chapters.len() > 50 {
                return Err(invalid("每次可创建 1 至 50 章"));
            }
            let mut inputs = Vec::new();
            for chapter in chapters {
                required(chapter, "title")?;
                let mut data = chapter.clone();
                data["projectId"] = json!(project);
                data["parentId"] = args.get("parentId").cloned().unwrap_or(Value::Null);
                data["level"] = json!("chapter");
                inputs.push(serde_json::from_value(data).map_err(invalid)?);
            }
            serde_json::to_value(lib.create_outline_batch(inputs).map_err(invalid)?)
                .map_err(invalid)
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
        .filter(|a| a["enabled"] == true)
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

pub async fn audit_setting(
    lib: &Library,
    project: &str,
    text: &str,
    model: Option<&archilore_models::ModelConfig>,
) -> Result<Value, NarrativeError> {
    if text.trim().is_empty() {
        return Err(invalid("请提供待核对的正文"));
    }
    let context = json!({"axioms":lib.list_axioms(project).map_err(invalid)?.into_iter().filter(|a|a["enabled"]==true).collect::<Vec<_>>(),"characters":lib.list_characters(project).map_err(invalid)?,"locations":lib.list_locations(project).map_err(invalid)?,"text":text});
    let attempted = if let Some(model) = model {
        model.json("对照已确认规则、人物性格和能力约束、地点核对正文，只指出有证据的冲突。输出 JSON：{passed:boolean,violations:[{type:axiom/character/geography/timeline/foreshadowing,severity:error/warning,message:string,rule:string,suggestion:string,relatedId?:string}]}。", &context.to_string()).await
    } else {
        Err("未配置模型，使用本地核对".into())
    };
    match attempted.and_then(validate_audit) {
        Ok(mut result) => {
            result["usedFallback"] = json!(false);
            Ok(result)
        }
        Err(reason) => {
            let mut result = audit_lore(lib, project, text)?;
            result["fallbackReason"] = json!(reason);
            Ok(result)
        }
    }
}

fn validate_audit(value: Value) -> Result<Value, String> {
    let rows = value["violations"].as_array().ok_or("审查结果格式无效")?;
    for row in rows {
        for key in ["message", "rule", "suggestion"] {
            if !row[key].is_string() {
                return Err("审查结果缺少说明".into());
            }
        }
        if ![
            "axiom",
            "character",
            "geography",
            "timeline",
            "foreshadowing",
        ]
        .contains(&row["type"].as_str().unwrap_or(""))
            || !["error", "warning"].contains(&row["severity"].as_str().unwrap_or(""))
        {
            return Err("审查结果类别无效".into());
        }
    }
    Ok(json!({"passed":rows.is_empty(),"violations":rows}))
}

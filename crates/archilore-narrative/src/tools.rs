use crate::{character_proposal, location_proposal, proposals::invalid, NarrativeError};
use archilore_library::{Library, OutlineNodeInput};
use rig::{
    message::ToolName,
    tool::{DynamicTool, ToolExecutionError, ToolOutput},
};
use serde_json::{json, Value};
use std::sync::Arc;

pub const COWRITE_TOOLS: &[(&str, &str)] = &[
    ("audit_lore", "只读核对正文与当前作品的法则、人物约束。"),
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
    ("get_outline", "读取当前作品大纲，返回真实的章节 ID。"),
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

pub fn cowrite_tools(
    library: Arc<Library>,
    project_id: &str,
    model: Option<archilore_models::ModelConfig>,
) -> Vec<DynamicTool> {
    COWRITE_TOOLS
        .iter()
        .map(|&(name, description)| {
            let library = library.clone();
            let project = project_id.to_string();
            let model = model.clone();
            DynamicTool::new(
                ToolName::new(name).expect("static tool name"),
                description,
                parameters(name),
                move |args| {
                    let library = library.clone();
                    let project = project.clone();
                    let model = model.clone();
                    Box::pin(async move {
                        let result = if name == "audit_lore" {
                            match required(&args, "text") {
                                Ok(text) => {
                                    audit_setting(&library, &project, text, model.as_ref()).await
                                }
                                Err(error) => Err(error),
                            }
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
        "get_outline" => (json!({}), vec![]),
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
        "get_outline" => {
            serde_json::to_value(lib.load_outline(project).map_err(invalid)?).map_err(invalid)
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
        model.json("对照已确认法则、人物性格和能力约束、地点核对正文，只指出有证据的冲突。输出 JSON：{passed:boolean,violations:[{type:axiom/character/geography/timeline/foreshadowing,severity:error/warning,message:string,rule:string,suggestion:string,relatedId?:string}]}。", &context.to_string()).await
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

//! Author-requested drafts. Generated entities remain proposals until accepted.
use archilore_library::Library;
use archilore_narrative::{character_proposal, location_proposal, rewrite_de_ai};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use uuid::Uuid;

pub use archilore_models::{parse_model_json, ModelConfig};

pub async fn generate_once(
    library: &Library,
    data: &Value,
    config: &ModelConfig,
) -> Result<String, String> {
    let prompt = required(data, "prompt")?;
    let project = required(data, "projectId")?;
    let caps = archilore_models::model_caps(&config.provider, &config.model, None);
    let mode = crate::context::Mode::parse(data.get("mode").and_then(Value::as_str), false);
    let budget = crate::context::plan_budget(
        caps,
        crate::context::Tier::Standard,
        mode.output_want(0),
        None,
        0,
    );
    let packet = crate::context::build_packet(
        library,
        &crate::context::PacketInput {
            project_id: project,
            node_id: data.get("activeNodeId").and_then(Value::as_str),
            mode,
            history: &[],
            request: prompt,
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: false,
        },
        &budget,
        0,
    )
    .map_err(|e| e.to_string())?;
    config.complete(&packet.system, &packet.final_user).await
}

fn text<'a>(data: &'a Value, key: &str) -> &'a str {
    data.get(key).and_then(Value::as_str).unwrap_or("").trim()
}
fn short(text: &str, n: usize) -> String {
    text.chars().take(n).collect()
}
fn required<'a>(data: &'a Value, key: &str) -> Result<&'a str, String> {
    let value = text(data, key);
    if value.is_empty() {
        Err(format!("请提供有效的 {key}"))
    } else {
        Ok(value)
    }
}

#[derive(Deserialize, Serialize)]
struct AxiomDraft {
    title: String,
    content: String,
    #[serde(default = "custom")]
    category: String,
    #[serde(default = "project_scope")]
    scope: String,
}
fn custom() -> String {
    "custom".into()
}
fn project_scope() -> String {
    "project".into()
}

#[derive(Deserialize, Serialize)]
struct TitleDraft {
    #[serde(default)]
    id: String,
    title: String,
    #[serde(default)]
    style: String,
    #[serde(default)]
    rationale: String,
}
#[derive(Deserialize, Serialize)]
struct BrandingDraft {
    #[serde(default)]
    id: String,
    title: String,
    logline: String,
    synopsis: String,
    #[serde(default)]
    style: String,
    #[serde(default)]
    tags: Vec<String>,
}
#[derive(Deserialize, Serialize)]
struct NameDraft {
    #[serde(default)]
    id: String,
    name: String,
    #[serde(default)]
    category: String,
    #[serde(default)]
    meaning: String,
    #[serde(default)]
    tag: String,
    #[serde(default)]
    detail: String,
}

pub async fn authoring(
    library: &Library,
    kind: &str,
    mut data: Value,
    config: Result<ModelConfig, String>,
) -> Result<Value, String> {
    if !data.is_object() {
        return Err("创作请求格式无效".into());
    }
    let project = text(&data, "projectId").to_string();
    if ["character", "location", "axiom", "extract", "deai"].contains(&kind) {
        required(&data, "projectId")?;
        if library
            .open_project(&project)
            .map_err(|e| e.to_string())?
            .is_none()
        {
            return Err("作品未找到".into());
        }
    }
    if ["extract", "deai"].contains(&kind) {
        required(&data, "text")?;
    }
    if kind == "deai"
        && !["show_dont_tell", "pacing_speedup", "pure_de_ai"].contains(&text(&data, "style"))
    {
        return Err("不支持的润色方式".into());
    }
    if kind == "names"
        && !["character", "location", "technique", "artifact", "faction"]
            .contains(&text(&data, "category"))
    {
        return Err("不支持的起名类别".into());
    }
    if kind == "extract" {
        data["text"] = json!(short(text(&data, "text"), 4000));
    }
    if kind == "titles" {
        let chapter = text(&data, "chapterText").to_string();
        if chapter.chars().count() > 2000 {
            data["chapterText"] = json!(format!(
                "{}\n[中略]\n{}",
                short(&chapter, 1200),
                chapter
                    .chars()
                    .skip(chapter.chars().count() - 800)
                    .collect::<String>()
            ));
        }
    }
    let context = if project.is_empty() {
        Value::Null
    } else {
        json!({"project":library.open_project(&project).map_err(|e|e.to_string())?,"characters":library.list_characters(&project).map_err(|e|e.to_string())?,"locations":library.list_locations(&project).map_err(|e|e.to_string())?})
    };
    let system = match kind {
        "character" => "只返回人物草案 JSON：name, aliases:string[], role(protagonist/antagonist/supporting/minor), summary, appearance, visualAnchorPrompt(英文视觉锚点), personality:string[], motivation, backstory, weaknesses:string[], abilities:{name,description}[], constraints:string[]。符合已有规则，避免重名，不写入档案。",
        "location" => "只返回地点草案 JSON：name, type(landmark/interior/exterior/realm), summary, description, visualAnchorPrompt(英文视觉锚点), factions:string[], rules:string[]。不写入档案。",
        "axiom" => "只返回规则草案 JSON：title, content, category(power/physics/geography/society/constraint/custom), scope(project/series)。说明机制、限制、触发条件和代价，遵循作者选定的类别和范围。不写入档案。",
        "extract" => "只提取正文实际提到的人物和地点，不补造实体。返回 JSON：{characters:[{name,aliases:[],role:'supporting',summary,appearance,visualAnchorPrompt,personality:[]}],locations:[{name,type:'landmark',summary,description,visualAnchorPrompt,rules:[]}]}。不要声称已保存。",
        "names" => "按作者的类别、题材、性别、姓氏、属性与品阶起名，避免这本书或其所属系列中已有的名称及别名。返回 JSON：{candidates:[{name,meaning,tag,detail}]}。数量使用 count，最多 12 个。",
        "branding" => "生成四种风格的小说书名和文案，遵循作者题材与构思。返回 JSON：{candidates:[{title,logline,synopsis,style,tags:[]}]}。",
        "titles" => "根据正文和梗概生成 5 个章节标题，覆盖对仗、戏剧冲突、悬念、动作、意象。返回 JSON：{candidates:[{title,style,rationale}]}。",
        "deai" => "润色正文，保留人物、事实、因果和叙述人称。pure_de_ai 仅去套话，show_dont_tell 用动作与生理反应呈现情绪，pacing_speedup 缩短句段推进节奏，遵循 customInstruction。返回 JSON：{polishedText,changesSummary:string[]}。",
        _ => return Err("未知创作功能".into()),
    };
    let prompt = json!({"request":data,"confirmedContext":context}).to_string();
    let attempted = match &config {
        Ok(model) => model.json(system, &prompt).await,
        Err(e) => Err(e.clone()),
    };
    let normalized = attempted.and_then(|value| normalize(library, kind, &data, value));
    match normalized {
        Ok(mut value) => {
            value["usedFallback"] = json!(false);
            Ok(value)
        }
        Err(reason) => {
            let draft = fallback(library, kind, &data)?;
            let mut result = normalize(library, kind, &data, draft)?;
            result["usedFallback"] = json!(true);
            result["fallbackReason"] = json!(reason);
            Ok(result)
        }
    }
}

fn normalize(library: &Library, kind: &str, data: &Value, value: Value) -> Result<Value, String> {
    let project = text(data, "projectId");
    let proposal = value
        .get("proposal")
        .cloned()
        .unwrap_or_else(|| value.clone());
    match kind {
        "character" => character_proposal(library, project, proposal).map_err(|e| e.to_string()),
        "location" => location_proposal(library, project, proposal).map_err(|e| e.to_string()),
        "axiom" => {
            let mut draft: AxiomDraft =
                serde_json::from_value(proposal).map_err(|e| e.to_string())?;
            if !text(data, "category").is_empty() {
                draft.category = text(data, "category").into();
            }
            if !text(data, "scope").is_empty() {
                draft.scope = text(data, "scope").into();
            }
            if draft.title.trim().is_empty()
                || draft.content.trim().is_empty()
                || ![
                    "power",
                    "physics",
                    "geography",
                    "society",
                    "constraint",
                    "custom",
                ]
                .contains(&draft.category.as_str())
                || !["project", "series"].contains(&draft.scope.as_str())
            {
                return Err("规则草案内容无效".into());
            }
            let matched = library
                .list_axioms(project)
                .map_err(|e| e.to_string())?
                .into_iter()
                .find(|a| text(a, "title") == draft.title.trim());
            Ok(
                json!({"proposal":draft,"isNew":matched.is_none(),"existingMatch":matched.map(|a|json!({"id":a["id"],"title":a["title"],"matchType":"exact_title"}))}),
            )
        }
        "extract" => {
            let mut result = json!({"characters":[],"locations":[]});
            for key in ["characters", "locations"] {
                let rows = value[key].as_array().ok_or("实体列表格式无效")?;
                let mut seen = HashSet::new();
                for row in rows {
                    let checked = if key == "characters" {
                        character_proposal(library, project, row.clone())
                    } else {
                        location_proposal(library, project, row.clone())
                    }
                    .map_err(|e| e.to_string())?;
                    let mut item = checked["proposal"].clone();
                    let identity = checked["existingMatch"]["id"]
                        .as_str()
                        .unwrap_or(text(&item, "name"))
                        .to_lowercase();
                    if !seen.insert(identity) {
                        continue;
                    }
                    item["isExisting"] = json!(checked["isNew"] == false);
                    item["existingId"] = checked["existingMatch"]["id"].clone();
                    result[key].as_array_mut().expect("array").push(item);
                }
            }
            Ok(result)
        }
        "names" => {
            let rows = value.get("candidates").unwrap_or(&value).clone();
            let candidates: Vec<NameDraft> =
                serde_json::from_value(rows).map_err(|e| e.to_string())?;
            let mut seen = collision_names(library, data)?;
            let count = data["count"].as_u64().unwrap_or(6).clamp(1, 12) as usize;
            let mut result = Vec::new();
            let mut collisions = 0;
            for mut item in candidates {
                item.name = item.name.trim().into();
                if item.name.is_empty() {
                    continue;
                }
                if !seen.insert(item.name.to_lowercase()) {
                    collisions += 1;
                    continue;
                }
                item.category = text(data, "category").into();
                item.id = Uuid::new_v4().to_string();
                result.push(item);
                if result.len() == count {
                    break;
                }
            }
            if result.is_empty() {
                return Err("没有可用且不重名的名字".into());
            }
            Ok(json!({"candidates":result,"existingCollisionCount":collisions}))
        }
        "branding" => {
            let mut candidates: Vec<BrandingDraft> =
                serde_json::from_value(value["candidates"].clone()).map_err(|e| e.to_string())?;
            if candidates.is_empty()
                || candidates
                    .iter()
                    .any(|d| d.title.trim().is_empty() || d.synopsis.trim().is_empty())
            {
                return Err("书名或简介为空".into());
            }
            for item in &mut candidates {
                item.id = Uuid::new_v4().to_string();
            }
            Ok(json!({"candidates":candidates}))
        }
        "titles" => {
            let mut candidates: Vec<TitleDraft> =
                serde_json::from_value(value["candidates"].clone()).map_err(|e| e.to_string())?;
            if candidates.is_empty() || candidates.iter().any(|d| d.title.trim().is_empty()) {
                return Err("章名为空".into());
            }
            for item in &mut candidates {
                item.id = Uuid::new_v4().to_string();
            }
            Ok(json!({"candidates":candidates}))
        }
        "deai" => {
            required(&value, "polishedText")?;
            let changes: Vec<String> = serde_json::from_value(value["changesSummary"].clone())
                .map_err(|e| e.to_string())?;
            Ok(
                json!({"originalText":data["text"],"polishedText":value["polishedText"],"style":data["style"],"changesSummary":changes}),
            )
        }
        _ => Err("未知创作功能".into()),
    }
}

/// Names already used where the new entity would live: the whole series for a
/// book in one, otherwise only the book itself. Nothing is borrowed from
/// unrelated books.
fn collision_names(library: &Library, data: &Value) -> Result<HashSet<String>, String> {
    let project = text(data, "projectId");
    let series = if !project.is_empty() {
        library
            .open_project(project)
            .map_err(|e| e.to_string())?
            .ok_or("作品未找到")?
            .project
            .series_id
    } else {
        Some(text(data, "seriesId").to_string()).filter(|id| !id.is_empty())
    };
    let books: Vec<String> = match series {
        Some(id) => library
            .series_projects(&id)
            .map_err(|e| e.to_string())?
            .into_iter()
            .map(|p| p.id)
            .collect(),
        None if !project.is_empty() => vec![project.to_string()],
        None => Vec::new(),
    };
    let mut names = HashSet::new();
    for p in books {
        for entity in library
            .list_characters(&p)
            .map_err(|e| e.to_string())?
            .into_iter()
            .chain(library.list_locations(&p).map_err(|e| e.to_string())?)
        {
            names.insert(text(&entity, "name").to_lowercase());
            if let Some(aliases) = entity["aliases"].as_array() {
                names.extend(
                    aliases
                        .iter()
                        .filter_map(Value::as_str)
                        .map(str::to_lowercase),
                );
            }
        }
    }
    Ok(names)
}

fn fallback(library: &Library, kind: &str, data: &Value) -> Result<Value, String> {
    let hint = text(data, "prompt");
    match kind {
        "character" => Ok(
            json!({"name":if hint.is_empty() {"沈青霜".into()} else {format!("{}清玄",short(hint,2))},"aliases":["青玉剑客","夜游子"],"role":"supporting","summary":"身负师门重托、孤身游走在黑白两道边界的冷峻剑士。","appearance":"青灰劲装，腰佩玄铁短剑，目光冷静。","visualAnchorPrompt":"stoic swordsman, faded cyan-grey robes, obsidian short sword","personality":["隐忍","重诺","外冷内热"],"motivation":"追查旧事并护送关键信物。"}),
        ),
        "location" => Ok(
            json!({"name":if hint.is_empty() {"栖云古渡".into()} else {format!("{}古墟",short(hint,3))},"type":"landmark","summary":"横跨天堑的废弃浮空渡口。","description":"青铜锁链串联悬空碎石，风带着硫磺与松脂气味。岩缝渗出幽蓝磷光。","visualAnchorPrompt":"ancient floating ferry dock, broken bronze chains, blue mist","factions":["流亡修士","黑市摆渡人"],"rules":["暴风雨期间禁止浮空","不可在渡头点燃明火"]}),
        ),
        "axiom" => {
            let category = if text(data, "category").is_empty() {
                "power"
            } else {
                text(data, "category")
            };
            let (title, content) = match category {
                "physics" => (
                    "灵气守恒与潮汐衰竭",
                    "汲取灵气必伴随等量损耗，过量汲取将使当地七日内灵力枯竭。",
                ),
                "geography" => (
                    "深渊禁空界标",
                    "跨越深渊上方时，浮空器物失效，必须沿地面界标通行。",
                ),
                "society" => (
                    "道契契约与命魂烙印",
                    "入宗者立命牌，违背约定将失去宗门庇护并承担约定的代价。",
                ),
                "constraint" => (
                    "因果反噬红线",
                    "夺取凡人寿元会引动因果反冲，三日内修为跌落一个境界。",
                ),
                _ => (
                    "境界借力与反噬",
                    "借用超越当前境界的力量必须消耗寿元，透支后七日内不可再次施术。",
                ),
            };
            Ok(
                json!({"title":if hint.is_empty(){title.into()}else{format!("{}之约",short(hint,10))},"content":if hint.is_empty(){content.into()}else{format!("围绕“{hint}”：{content}")},"category":category,"scope":if text(data,"scope").is_empty(){"project"}else{text(data,"scope")}}),
            )
        }
        "extract" => {
            let content = text(data, "text");
            let project = text(data, "projectId");
            let people = library
                .list_characters(project)
                .map_err(|e| e.to_string())?
                .into_iter()
                .filter(|p| {
                    content.contains(text(p, "name"))
                        || p["aliases"].as_array().is_some_and(|a| {
                            a.iter()
                                .filter_map(Value::as_str)
                                .any(|name| !name.is_empty() && content.contains(name))
                        })
                })
                .collect::<Vec<_>>();
            let places = library
                .list_locations(project)
                .map_err(|e| e.to_string())?
                .into_iter()
                .filter(|p| content.contains(text(p, "name")))
                .collect::<Vec<_>>();
            Ok(json!({"characters":people,"locations":places}))
        }
        "names" => fallback_names(library, data),
        "deai" => Ok(rewrite_de_ai(text(data, "text"), text(data, "style"))),
        "titles" => {
            let prefix = regex::Regex::new(r"^第[一二三四五六七八九十百千万0-9]+[章节卷回]?")
                .expect("title pattern")
                .find(text(data, "currentTitle"))
                .map(|m| m.as_str())
                .unwrap_or("");
            Ok(
                json!({"candidates":([("剑破虚空，寒芒裂夜","四字对仗"),("局中之局，谁为弃子","戏剧冲突"),("门缝下的最后一封信","悬念留钩"),("这一刀，斩断因果","动作场面"),("霜雪落尽，故人长绝","诗意意象")].iter().map(|(title,style)|json!({"title":format!("{prefix} {title}").trim(),"style":style,"rationale":"本地备选标题，请按实际情节核对"})).collect::<Vec<_>>())}),
            )
        }
        "branding" => {
            let seed = [text(data, "idea"), text(data, "currentName"), "神秘世界"]
                .into_iter()
                .find(|s| !s.is_empty())
                .unwrap_or("神秘世界");
            Ok(
                json!({"candidates":([(format!("全球异变：从{}开始",short(seed,4)),"爆款爽感"),(format!("星火纪元：{}彼岸",short(seed,5)),"史诗正剧"),("不可名状之境：第七类秘辛".into(),"悬疑隐秘"),(format!("我在{}打造至高天庭",short(seed,4)),"脑洞反差")].iter().map(|(title,style)|json!({"title":title,"logline":format!("围绕{}展开的命运与抗争。",short(seed,20)),"synopsis":format!("{}。当平静的生活被打破，主人公必须面对新的危机，在选择中寻找出路。",short(seed,100)),"style":style,"tags":[text(data,"genre")]})).collect::<Vec<_>>())}),
            )
        }
        _ => Err("该功能没有离线回退".into()),
    }
}

fn fallback_names(library: &Library, data: &Value) -> Result<Value, String> {
    use crate::naming_words::*;
    let category = text(data, "category");
    let (roots, suffixes) = match category {
        "character" => (
            SURNAMES_CLASSIC,
            match text(data, "gender") {
                "male" => GIVEN_NAMES_MALE,
                "female" => GIVEN_NAMES_FEMALE,
                _ => GIVEN_NAMES_NEUTRAL,
            },
        ),
        "location" => (LOCATION_PREFIXES, LOCATION_SUFFIXES),
        "technique" => (TECHNIQUE_ROOTS, TECHNIQUE_TYPES),
        "artifact" => (ARTIFACT_ROOTS, ARTIFACT_TYPES),
        "faction" => (FACTION_ROOTS, FACTION_TYPES),
        _ => return Err("不支持的起名类别".into()),
    };
    let mut names = collision_names(library, data)?;
    let count = data["count"].as_u64().unwrap_or(6).clamp(1, 12) as usize;
    let offset = (Uuid::new_v4().as_u128() % (roots.len() * suffixes.len()) as u128) as usize;
    let mut rows = Vec::new();
    for i in 0..roots.len() * suffixes.len() {
        let root = if category == "character" && !text(data, "surname").is_empty() {
            text(data, "surname")
        } else {
            roots[(i + offset) / suffixes.len() % roots.len()]
        };
        let suffix = suffixes[(i + offset) % suffixes.len()];
        let name = format!("{root}{suffix}");
        if !names.insert(name.to_lowercase()) {
            continue;
        }
        rows.push(json!({"name":name,"category":category,"meaning":format!("以“{root}”承意，以“{suffix}”定形。"),"tag":"本地灵感","detail":format!("{} {} {}",text(data,"hint"),text(data,"tier"),text(data,"element")).trim()}));
        if rows.len() == count {
            break;
        }
    }
    Ok(json!({"candidates":rows}))
}

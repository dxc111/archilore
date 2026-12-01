use crate::context::budget_blend as blend_ratio;
use crate::context::{
    build_packet, estimate_tokens, fit_latest, plan_budget, Budget, Cursor, Mode, PacketInput,
    ProseFallback, Tier, MAX_LEVEL,
};
use archilore_library::{walk_active_path, Library};
use archilore_models::{
    completion_model, context_exceeded, model_caps, parse_context_limit, parse_prompt_tokens,
    redact_error,
};
use archilore_narrative::{cowrite_tools, ToolOptions};
use archilore_secrets::{get_model_profile, update_model_profile};
use futures::StreamExt;
use rig::completion::{CacheRetention, FinishReason, GenerationOptions, OnUnsupported};
use rig::message::Message;
use rig::prelude::{AgentBuilder, MultiTurnStreamItem};
use rig::streaming::{Item, StreamEvent};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;
use tokio::sync::watch;
use uuid::Uuid;

#[derive(Clone)]
struct TurnControl {
    cancel: watch::Sender<bool>,
    saved: watch::Receiver<Option<Result<(), String>>>,
}
static CANCELS: OnceLock<Mutex<HashMap<String, TurnControl>>> = OnceLock::new();
fn cancels() -> &'static Mutex<HashMap<String, TurnControl>> {
    CANCELS.get_or_init(|| Mutex::new(HashMap::new()))
}

struct PendingDraft {
    library: Arc<Library>,
    message_id: Option<String>,
    parent_id: Option<String>,
    content: String,
    metadata: Value,
}
static DRAFTS: OnceLock<Mutex<HashMap<String, PendingDraft>>> = OnceLock::new();
fn drafts() -> &'static Mutex<HashMap<String, PendingDraft>> {
    DRAFTS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn save_draft(session: &str) -> Result<Option<archilore_library::ChatMessage>, String> {
    let mut pending = drafts().lock().map_err(|_| "草稿状态锁不可用")?;
    let Some(draft) = pending.get(session) else {
        return Ok(None);
    };
    if draft
        .library
        .get_session(session)
        .map_err(|e| e.to_string())?
        .is_none()
    {
        pending.remove(session);
        return Ok(None);
    }
    let message = if let Some(id) = &draft.message_id {
        draft
            .library
            .update_message(session, id, &draft.content, &draft.metadata)
    } else {
        draft.library.append_message(
            session,
            draft.parent_id.as_deref(),
            "assistant",
            &draft.content,
            &draft.metadata,
        )
    }
    .map_err(|e| e.to_string())?;
    pending.remove(session);
    Ok(Some(message))
}

pub fn abort_turn(session_id: &str) -> bool {
    cancels()
        .lock()
        .ok()
        .and_then(|map| {
            map.get(session_id)
                .map(|control| control.cancel.send(true).is_ok())
        })
        .unwrap_or(false)
}

pub async fn pause_all_turns() -> Result<(), String> {
    let controls: Vec<_> = cancels()
        .lock()
        .map_err(|_| "伴写状态锁不可用")?
        .values()
        .cloned()
        .collect();
    for control in &controls {
        let _ = control.cancel.send(true);
    }
    for mut control in controls {
        let result = tokio::time::timeout(std::time::Duration::from_secs(5), async {
            loop {
                if let Some(result) = control.saved.borrow().clone() {
                    return result;
                }
                control
                    .saved
                    .changed()
                    .await
                    .map_err(|_| "无法确认伴写草稿是否保存".to_string())?;
            }
        })
        .await
        .map_err(|_| "伴写草稿尚未保存，请稍后再关闭")?;
        result?;
    }
    save_drafts_for_close()
}

fn save_drafts_for_close() -> Result<(), String> {
    let sessions: Vec<_> = drafts()
        .lock()
        .map_err(|_| "草稿状态锁不可用")?
        .keys()
        .cloned()
        .collect();
    for session in sessions {
        save_draft(&session)?;
    }
    Ok(())
}

struct ActiveTurn {
    session: String,
    saved: bool,
    finished: watch::Sender<Option<Result<(), String>>>,
}
impl Drop for ActiveTurn {
    fn drop(&mut self) {
        self.finished.send_replace(Some(if self.saved {
            Ok(())
        } else {
            Err("伴写草稿尚未写入磁盘，请保留窗口并重试保存".into())
        }));
        if let Ok(mut map) = cancels().lock() {
            map.remove(&self.session);
        }
    }
}

#[derive(Clone, Default)]
pub struct TurnRequest {
    pub session_id: String,
    pub project_id: String,
    pub active_node_id: Option<String>,
    pub resume_message_id: Option<String>,
    pub prompt: String,
    pub provider: String,
    pub model_id: String,
    pub api_key: String,
    pub base_url: String,
    /// `draft`, `rewrite`, `chat`, …; inferred when absent.
    pub mode: Option<String>,
    /// The passage the author selected, sent verbatim.
    pub selection: Option<String>,
    pub cursor: Option<Cursor>,
    pub fallback: Option<ProseFallback>,
    pub attached_lore_ids: Vec<String>,
}

/// Estimated tokens of the tool definitions the request carries.
fn tool_tokens(tools: &[rig::tool::DynamicTool]) -> usize {
    tools
        .iter()
        .map(|tool| {
            let def = tool.definition();
            estimate_tokens(&format!(
                "{}{}{}",
                def.name, def.description, def.parameters
            )) + 8
        })
        .sum()
}

pub async fn run_turn(
    library: Arc<Library>,
    request: TurnRequest,
    mut emit: impl FnMut(Value),
) -> Result<Value, String> {
    let started = Instant::now();
    let turn_id = Uuid::new_v4().to_string();
    let session = library
        .get_session(&request.session_id)
        .map_err(|e| e.to_string())?
        .ok_or("会话未找到")?;
    if session.project_id != request.project_id {
        return Err("会话不属于当前作品".into());
    }
    let (sender, mut cancel) = watch::channel(false);
    let (finished, saved) = watch::channel(None);
    {
        let mut map = cancels().lock().map_err(|_| "伴写状态锁不可用")?;
        if map.contains_key(&request.session_id) {
            return Err("这段会话仍在生成，请先暂停".into());
        }
        map.insert(
            request.session_id.clone(),
            TurnControl {
                cancel: sender,
                saved,
            },
        );
    }
    let mut active = ActiveTurn {
        session: request.session_id.clone(),
        saved: true,
        finished,
    };
    save_draft(&request.session_id)?;
    let active_node = request
        .active_node_id
        .as_deref()
        .or(session.node_id.as_deref());
    if let Some(node) = active_node {
        library
            .require_node(&request.project_id, node)
            .map_err(|e| e.to_string())?;
    }
    let mut history = library
        .active_path(&request.session_id)
        .map_err(|e| e.to_string())?;
    let original = if let Some(id) = &request.resume_message_id {
        let all = library
            .list_messages(&request.session_id)
            .map_err(|e| e.to_string())?;
        let message = all
            .iter()
            .find(|m| &m.id == id && m.role == "assistant")
            .cloned()
            .ok_or("待续写消息未找到")?;
        history = walk_active_path(&all, Some(id));
        history.pop();
        Some(message)
    } else {
        None
    };
    let base = original.as_ref().map(|m| m.content.as_str()).unwrap_or("");
    // Continuing a draft keeps the request that started it; only the
    // draft's ending is sent (§6.6).
    let author_words = if original.is_some() {
        while history.last().is_some_and(|m| m.role == "tool") {
            history.pop();
        }
        match history.last() {
            Some(m) if m.role == "user" => history.pop().map(|m| m.content).unwrap_or_default(),
            _ => String::new(),
        }
    } else {
        request.prompt.clone()
    };
    if original.is_none() && author_words.trim().is_empty() {
        return Err("请输入本轮创作要求".into());
    }
    let selection = request
        .selection
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let mode = match &original {
        Some(m) => Mode::parse(m.metadata["turn"]["mode"].as_str().or(Some("draft")), false),
        None => Mode::parse(request.mode.as_deref(), selection.is_some()),
    };
    let provider = archilore_secrets::normalize_provider(&request.provider);
    let root = library.data_root().to_path_buf();
    let profile = get_model_profile(&root, &provider, &request.model_id).unwrap_or_default();
    let mut caps = model_caps(&provider, &request.model_id, profile.context_window);
    let tier = Tier::from_setting(&library.get_setting("ai.budgetTier").unwrap_or(Value::Null));
    let use_tools = profile.supports_tools != Some(false) && caps.window >= 8_192;
    let desk_skills: Vec<String> = crate::style::load_desk(&library, &request.project_id)
        .map(|d| d.skills.into_iter().map(|(name, _)| name).collect())
        .unwrap_or_default();
    let model_config = archilore_models::ModelConfig {
        provider: provider.clone(),
        model: request.model_id.clone(),
        key: request.api_key.clone(),
        base: request.base_url.clone(),
    };
    // Mode::Rewrite only allows 2 read tools (get_lore, use_skill), and small
    // windows (< 16K) cannot afford 16 schemas; prune to the mode's allowed set
    // there while keeping the fixed 16-tool schema set on regular windows/modes
    // for prompt-cache stability.
    let prune_schemas = mode == Mode::Rewrite || caps.window < 16_384;
    let allowed_tools: Option<Vec<String>> = mode
        .tool_policy()
        .map(|names| names.iter().map(|n| n.to_string()).collect());
    let build_tools = |budget: &Budget| -> Vec<rig::tool::DynamicTool> {
        if !use_tools {
            return Vec::new();
        }
        let source_kind = match mode {
            Mode::Expand => "expand",
            Mode::Reconcile => "reconcile",
            _ => "session",
        };
        let mut list = cowrite_tools(
            library.clone(),
            &request.project_id,
            Some(model_config.clone()),
            ToolOptions {
                read_budget_chars: (budget.input / 4).clamp(2_000, 20_000),
                chapter_page_chars: (budget.input / 8).clamp(1_000, 4_000),
                current_node: active_node.map(str::to_string),
                session_id: Some(request.session_id.clone()),
                group_id: Some(turn_id.clone()),
                source_kind: source_kind.into(),
                allowed: allowed_tools.clone(),
                skills: desk_skills.clone(),
            },
        );
        if prune_schemas {
            if let Some(allowed) = &allowed_tools {
                list.retain(|t| allowed.iter().any(|a| a == t.name().as_str()));
            }
        }
        list
    };
    let probe = if use_tools {
        let mut list = cowrite_tools(
            library.clone(),
            &request.project_id,
            None,
            ToolOptions::default(),
        );
        if prune_schemas {
            if let Some(allowed) = &allowed_tools {
                list.retain(|t| allowed.iter().any(|a| a == t.name().as_str()));
            }
        }
        list
    } else {
        Vec::new()
    };
    let definitions = tool_tokens(&probe);
    let selection_tokens = selection.map(estimate_tokens).unwrap_or(0);
    let plan = |caps: archilore_models::ModelCaps| {
        plan_budget(
            caps,
            tier,
            mode.output_want(selection_tokens),
            profile.token_ratio,
            definitions,
        )
    };
    let mut budget = plan(caps);
    let mut tools = build_tools(&budget);
    let draft_tail = original
        .as_ref()
        .map(|_| fit_latest(base, (budget.input / 8).clamp(200, 1500)));
    // Packs the model read earlier in this session stay in the prefix.
    let mut session_skills: Vec<String> = history
        .iter()
        .filter_map(|m| m.metadata["turn"]["skillsUsed"].as_array())
        .flatten()
        .filter_map(|v| v.as_str().map(str::to_string))
        .collect();
    session_skills.sort();
    session_skills.dedup();
    let packet_for = |budget: &Budget, level: u8, selection: Option<&str>, words: &str| {
        build_packet(
            &library,
            &PacketInput {
                project_id: &request.project_id,
                node_id: active_node,
                mode,
                history: &history,
                request: words,
                selection,
                cursor: request.cursor.as_ref(),
                fallback: request.fallback.as_ref(),
                attached: &request.attached_lore_ids,
                draft_tail: draft_tail.as_deref(),
                tools: use_tools,
                session_skills: &session_skills,
            },
            budget,
            level,
        )
        .map_err(|e| e.to_string())
    };
    // A selection too long for one request is rewritten in non-overlapping segments (§6.5).
    let segmented: Option<Vec<String>> = match selection {
        Some(sel) if mode == Mode::Rewrite && estimate_tokens(sel) * 10 > budget.input * 4 => {
            Some(crate::chunked::segments_no_overlap(sel, budget.input / 4))
        }
        _ => None,
    };
    let mut packet = match &segmented {
        Some(parts) => packet_for(&budget, 0, Some(&parts[0]), &author_words)?,
        None => packet_for(&budget, 0, selection, &author_words)?,
    };
    let mut omissions = packet.omissions.clone();
    let user_message = if original.is_none() {
        // 记下这一轮的材料，“换一种写法”从同一处重发时按原样带上（选段、光标、模式）
        let mut asked = json!({ "mode": mode.as_str() });
        if let Some(sel) = selection {
            asked["selection"] = json!({ "text": sel });
        }
        if let Some(cursor) = &request.cursor {
            asked["cursor"] = json!(cursor);
        }
        if !request.attached_lore_ids.is_empty() {
            asked["attachedLoreIds"] = json!(request.attached_lore_ids);
        }
        Some(
            library
                .append_message(
                    &request.session_id,
                    history.last().map(|m| m.id.as_str()),
                    "user",
                    &request.prompt,
                    &json!({ "request": asked }),
                )
                .map_err(|e| e.to_string())?,
        )
    } else {
        None
    };
    if let Some(node) = active_node {
        library
            .update_session_node(&request.session_id, Some(node))
            .map_err(|e| e.to_string())?;
    }
    let mut parent = user_message.as_ref().map(|m| m.id.clone());
    let mut metadata = original
        .as_ref()
        .map(|m| m.metadata.clone())
        .unwrap_or_else(|| json!({}));
    for key in [
        "proposals",
        "locationProposals",
        "foreshadowingProposals",
        "outlineDeletions",
        "entryProposals",
        "stateProposals",
        "outlineChanges",
    ] {
        if !metadata[key].is_array() {
            metadata[key] = json!([]);
        }
    }
    let mut text = String::new();
    let mut ttft = None;
    let mut traces: Vec<Value> = Vec::new();
    let mut tool_starts = HashMap::new();
    let mut pending_calls: HashMap<String, (String, Value)> = HashMap::new();
    let mut fetched: Vec<Value> = Vec::new();
    let mut usage = [0u64; 4];
    let mut status = "completed";
    let mut error = None;
    let mut retried = false;
    let mut first_input: Option<u64> = None;
    let mut skills_used: Vec<String> = Vec::new();
    let mut last_output = 0u64;
    let mut hit_length_limit = false;
    if let Some(parts) = &segmented {
        let total = parts.len();
        let mut previous = String::new();
        for (i, part) in parts.iter().enumerate() {
            if *cancel.borrow() {
                status = "paused";
                break;
            }
            let words = if previous.is_empty() {
                format!("{author_words}\n（选段较长，分成 {total} 段改写，这是第 1 段，只返回这一段的改写。）")
            } else {
                format!(
                    "{author_words}\n（这是第 {}/{total} 段。上一段改写后的结尾是：「{}」。保持衔接，只返回这一段的改写。）",
                    i + 1,
                    fit_latest(&previous, 200)
                )
            };
            let segment_packet = match packet_for(&budget, 0, Some(part), &words) {
                Ok(p) => p,
                Err(reason) => {
                    status = "error";
                    error = Some(reason);
                    break;
                }
            };
            let model = match completion_model(
                &provider,
                &request.api_key,
                &request.base_url,
                &request.model_id,
            ) {
                Ok(model) => model,
                Err(err) => {
                    status = "error";
                    error = Some(redact_error(&err.to_string(), &request.api_key));
                    break;
                }
            };
            let mut options = GenerationOptions::new().on_unsupported(OnUnsupported::Ignore);
            match provider.as_str() {
                "anthropic" => options = options.cache(CacheRetention::Short),
                "openai" => options = options.cache_key(request.project_id.clone()),
                _ => {}
            }
            let mut builder = AgentBuilder::new(model)
                .provider_option(
                    rig::providers::openai::extension::OpenAiOptions::default().store(false),
                )
                .options(options)
                .preamble(&segment_packet.system)
                .max_tokens(budget.output as u64)
                .default_max_turns(1);
            if provider == "ollama" {
                builder = builder.provider_option(
                    rig::providers::ollama::extension::OllamaOptions::default()
                        .num_ctx(caps.window as u32),
                );
            }
            let agent = builder.build();
            let mut stream = agent.prompt(segment_packet.final_user.as_str()).stream();
            let mut seg_out = String::new();
            let mut sep_needed = !text.is_empty();
            let mut seg_failed = false;
            loop {
                if *cancel.borrow() {
                    status = "paused";
                    break;
                }
                let next = tokio::select! {
                    biased;
                    _ = cancel.changed() => { status = "paused"; break; }
                    item = stream.next() => item,
                };
                let Some(item) = next else {
                    break;
                };
                match item {
                    Ok(MultiTurnStreamItem::StreamAssistantItem(Item::Event(
                        StreamEvent::Text { text: delta, .. },
                    ))) => {
                        ttft.get_or_insert(started.elapsed().as_millis() as u64);
                        if sep_needed {
                            text.push_str("\n\n");
                            emit(
                                json!({"type":"text","turnId":turn_id,"sessionId":request.session_id,"delta":"\n\n"}),
                            );
                            sep_needed = false;
                        }
                        seg_out.push_str(&delta);
                        text.push_str(&delta);
                        active.saved = false;
                        emit(
                            json!({"type":"text","turnId":turn_id,"sessionId":request.session_id,"delta":delta}),
                        );
                    }
                    Ok(MultiTurnStreamItem::CompletionCall(call)) => {
                        let input = call.usage.input_tokens.unwrap_or(0);
                        let cached = call.usage.cached_input_tokens.unwrap_or(0);
                        let created = call.usage.cache_creation_input_tokens.unwrap_or(0);
                        if first_input.is_none() && input > 0 {
                            first_input = Some(if provider == "anthropic" {
                                input + cached + created
                            } else {
                                input
                            });
                        }
                        usage[0] += input;
                        usage[1] += call.usage.output_tokens.unwrap_or(0);
                        usage[2] += cached;
                        usage[3] += created;
                        last_output = call.usage.output_tokens.unwrap_or(0);
                        hit_length_limit = matches!(call.finish_reason, Some(FinishReason::Length));
                    }
                    Ok(_) => {}
                    Err(err) => {
                        status = "error";
                        error = Some(redact_error(&err.to_string(), &request.api_key));
                        seg_failed = true;
                        break;
                    }
                }
            }
            if seg_failed || status != "completed" {
                break;
            }
            previous = seg_out;
        }
        omissions.push(format!("选段较长，分成 {total} 段依次改写"));
    }
    while segmented.is_none() {
        let model = match completion_model(
            &provider,
            &request.api_key,
            &request.base_url,
            &request.model_id,
        ) {
            Ok(model) => model,
            Err(err) => {
                status = "error";
                error = Some(redact_error(&err.to_string(), &request.api_key));
                break;
            }
        };
        let mut options = GenerationOptions::new().on_unsupported(OnUnsupported::Ignore);
        match provider.as_str() {
            "anthropic" => options = options.cache(CacheRetention::Short),
            "openai" => options = options.cache_key(request.project_id.clone()),
            _ => {}
        }
        let mut builder = AgentBuilder::new(model)
            .provider_option(
                rig::providers::openai::extension::OpenAiOptions::default().store(false),
            )
            .options(options)
            .preamble(&packet.system)
            .dynamic_tools(tools.clone())
            .max_tokens(budget.output as u64)
            .default_max_turns(mode.max_turns());
        if provider == "ollama" {
            builder = builder.provider_option(
                rig::providers::ollama::extension::OllamaOptions::default()
                    .num_ctx(caps.window as u32),
            );
        }
        let agent = builder.build();
        let prior: Vec<Message> = packet
            .history
            .iter()
            .map(|(role, content)| {
                if role == "user" {
                    Message::user(content.clone())
                } else {
                    Message::assistant(content.clone())
                }
            })
            .collect();
        let mut stream = agent
            .prompt(packet.final_user.as_str())
            .history(prior)
            .stream();
        let mut retry: Option<String> = None;
        loop {
            if *cancel.borrow() {
                status = "paused";
                break;
            }
            let next = tokio::select! {
                biased;
                _ = cancel.changed() => { status = "paused"; break; }
                item = stream.next() => item,
            };
            let Some(item) = next else {
                break;
            };
            match item {
                Ok(MultiTurnStreamItem::StreamAssistantItem(Item::Event(StreamEvent::Text {
                    text: delta,
                    ..
                }))) => {
                    ttft.get_or_insert(started.elapsed().as_millis() as u64);
                    text.push_str(&delta);
                    active.saved = false;
                    emit(
                        json!({"type":"text","turnId":turn_id,"sessionId":request.session_id,"delta":delta}),
                    );
                }
                Ok(MultiTurnStreamItem::ToolCall { tool_call }) => {
                    let name = tool_call.function.name.to_string();
                    let call_id = tool_call.id.to_string();
                    pending_calls.insert(
                        call_id.clone(),
                        (name.clone(), Value::Object(tool_call.function.arguments.clone())),
                    );
                    tool_starts.insert(call_id, Instant::now());
                    emit(
                        json!({"type":"tool","turnId":turn_id,"sessionId":request.session_id,"label":name,"phase":"start"}),
                    );
                }
                Ok(MultiTurnStreamItem::ToolResult { tool_result }) => {
                    let name = tool_result.name.to_string();
                    let id = tool_result.call.to_string();
                    let pending_args = pending_calls.remove(&id).map(|(_, args)| args);
                    let raw = tool_result
                        .content
                        .iter()
                        .filter_map(|part| match part {
                            rig::message::ToolResultContent::Json { value } => {
                                Some(value.to_string())
                            }
                            other => other.as_text().map(str::to_string),
                        })
                        .collect::<Vec<_>>()
                        .join("");
                    let duration = tool_starts
                        .remove(&id)
                        .map(|start| start.elapsed().as_millis() as u64)
                        .unwrap_or(0);
                    traces.push(json!({"name":name,"toolCallId":id,"durationMs":duration,"isError":tool_result.is_error,"summary":if tool_result.is_error { "工具参数或执行失败" } else { "已完成" }}));
                    emit(
                        json!({"type":"tool","turnId":turn_id,"sessionId":request.session_id,"label":name,"phase":"end"}),
                    );
                    if original.is_none() {
                        match library.append_message(
                            &request.session_id,
                            parent.as_deref(),
                            "tool",
                            &raw,
                            &json!({"kind":"tool_result","toolLabel":name,"toolCallId":id}),
                        ) {
                            Ok(row) => parent = Some(row.id),
                            Err(reason) => {
                                status = "error";
                                error = Some(reason.to_string());
                                break;
                            }
                        }
                    }
                    if !tool_result.is_error {
                        if let Ok(result) = serde_json::from_str::<Value>(&raw) {
                            if name == "use_skill" && result.get("notice").is_none() {
                                if let Some(skill) = result["name"]
                                    .as_str()
                                    .or_else(|| {
                                        pending_args
                                            .as_ref()
                                            .and_then(|a| a["name"].as_str())
                                    })
                                    .map(str::trim)
                                    .filter(|s| !s.is_empty())
                                {
                                    if !skills_used.iter().any(|s: &String| s == skill) {
                                        skills_used.push(skill.to_string());
                                    }
                                }
                            }
                            if let Some(label) =
                                fetched_label(&name, pending_args.as_ref(), &result)
                            {
                                let entry = json!({"tool": name, "label": label});
                                if !fetched.contains(&entry) {
                                    fetched.push(entry);
                                }
                            }
                            let proposal = match name.as_str() {
                                "propose_character" if result["isNew"] == true => {
                                    Some(("character", "proposals", result["proposal"].clone()))
                                }
                                "propose_location" if result["isNew"] == true => Some((
                                    "location",
                                    "locationProposals",
                                    result["proposal"].clone(),
                                )),
                                "propose_entry" if result["isNew"] == true => Some((
                                    "entry",
                                    "entryProposals",
                                    json!({"proposalId": result["proposalId"], "payload": result["payload"]}),
                                )),
                                "propose_state_change" => Some((
                                    "state",
                                    "stateProposals",
                                    json!({"proposalId": result["proposalId"], "payload": result["payload"]}),
                                )),
                                "propose_outline_change" => Some((
                                    "outline_change",
                                    "outlineChanges",
                                    json!({"proposalId": result["proposalId"], "payload": result["payload"]}),
                                )),
                                "propose_beats" => Some((
                                    "beats",
                                    "outlineChanges",
                                    json!({"proposalId": result["proposalId"], "kind": "beats", "payload": result["payload"]}),
                                )),
                                "propose_premise" => Some((
                                    "premise",
                                    "outlineChanges",
                                    json!({"proposalId": result["proposalId"], "kind": "premise", "payload": result["payload"]}),
                                )),
                                "propose_thread_touch" => Some((
                                    "thread_touch",
                                    "stateProposals",
                                    json!({"proposalId": result["proposalId"], "kind": "thread_touch", "payload": result["payload"]}),
                                )),
                                "propose_thread" => Some((
                                    "foreshadowing",
                                    "foreshadowingProposals",
                                    result["payload"].clone(),
                                )),
                                "delete_outline_node" => Some((
                                    "outline_delete",
                                    "outlineDeletions",
                                    result["payload"].clone(),
                                )),
                                _ => None,
                            };
                            if let Some((kind, key, payload)) = proposal {
                                active.saved = false;
                                metadata[key]
                                    .as_array_mut()
                                    .expect("proposal array")
                                    .push(payload.clone());
                                emit(
                                    json!({"type":"proposal","turnId":turn_id,"sessionId":request.session_id,"kind":kind,"payload":payload}),
                                );
                            }
                        }
                    }
                }
                Ok(MultiTurnStreamItem::CompletionCall(call)) => {
                    let input = call.usage.input_tokens.unwrap_or(0);
                    let cached = call.usage.cached_input_tokens.unwrap_or(0);
                    let created = call.usage.cache_creation_input_tokens.unwrap_or(0);
                    if first_input.is_none() && input > 0 {
                        // Anthropic reports cached prompt tokens apart from
                        // `input_tokens`; OpenAI-style usage already includes them.
                        first_input = Some(if provider == "anthropic" {
                            input + cached + created
                        } else {
                            input
                        });
                    }
                    usage[0] += input;
                    usage[1] += call.usage.output_tokens.unwrap_or(0);
                    usage[2] += cached;
                    usage[3] += created;
                    last_output = call.usage.output_tokens.unwrap_or(0);
                    hit_length_limit = matches!(call.finish_reason, Some(FinishReason::Length));
                }
                Ok(_) => {}
                Err(err) => {
                    let reason = redact_error(&err.to_string(), &request.api_key);
                    if !retried && text.is_empty() && traces.is_empty() && context_exceeded(&reason)
                    {
                        retry = Some(reason);
                    } else {
                        status = "error";
                        error = Some(reason);
                    }
                    break;
                }
            }
        }
        if let Some(reason) = retry {
            retried = true;
            // Learn the real limit when the vendor states it, then retry one
            // level smaller and in proportion to the overrun (§6.3).
            if let Some(limit) = parse_context_limit(&reason) {
                if (limit as usize) < caps.window {
                    let _ = update_model_profile(&root, &provider, &request.model_id, |p| {
                        p.context_window = Some(limit)
                    });
                    caps = model_caps(&provider, &request.model_id, Some(limit));
                }
            }
            let mut next = plan(caps);
            let scaled = match parse_prompt_tokens(&reason) {
                Some(sent) if sent > 0 => {
                    let limit = caps.window.saturating_sub(budget.output) as f64;
                    (packet.tokens as f64 * (limit / sent as f64) * 0.9) as usize
                }
                _ => budget.input * 6 / 10,
            };
            next = next.with_input(next.input.min(scaled).min(budget.input * 9 / 10));
            budget = next;
            tools = build_tools(&budget);
            match packet_for(
                &budget,
                (packet.level + 1).min(MAX_LEVEL),
                selection,
                &author_words,
            ) {
                Ok(reduced) => {
                    packet = reduced;
                    for note in &packet.omissions {
                        if !omissions.contains(note) {
                            omissions.push(note.clone());
                        }
                    }
                    omissions.push("模型报告上下文过长，已按它的上限压缩材料并重试一次".into());
                    emit(
                        json!({"type":"reset","turnId":turn_id,"sessionId":request.session_id,"reason":"context_retry"}),
                    );
                    continue;
                }
                Err(reason) => {
                    status = "error";
                    error = Some(reason);
                }
            }
        }
        break;
    }
    if status == "completed" && text.trim().is_empty() && traces.is_empty() {
        status = "error";
        error = Some("模型未返回正文，请重试或检查所选模型".into());
    }
    if status == "completed"
        && !text.trim().is_empty()
        && (hit_length_limit || last_output as usize >= budget.output.saturating_sub(16))
    {
        status = "paused";
        omissions.push("写到了这次的输出上限，可以点继续写".into());
    }
    if let Some(actual) = first_input {
        let raw = packet.tokens as f64 / budget.ratio + definitions as f64;
        if raw > 500.0 {
            let observed = actual as f64 / raw;
            let _ = update_model_profile(&root, &provider, &request.model_id, |p| {
                p.token_ratio = Some(blend_ratio(p.token_ratio, observed))
            });
        }
    }
    let mut provenance = packet.provenance.clone();
    provenance["actualInput"] = json!(first_input);
    provenance["fetched"] = json!(fetched);
    let full = join_continuation(base, &text);
    // 试读完成后自动把读者视角报告写入 chapter_reads，便于随时回看
    if mode == Mode::Read && status == "completed" && !full.trim().is_empty() {
        if let Some(nid) = active_node {
            if let Ok(prose) = library.chapter_prose(&request.project_id, nid) {
                let hash = archilore_library::content_hash(&prose);
                let _ = library.save_chapter_read(
                    &request.project_id,
                    nid,
                    &hash,
                    &json!({"text": full, "modelId": request.model_id, "provider": provider}),
                );
            }
        }
    }
    // 正文草稿里的常见套话列在回复旁；模型即使带着“去套话”也会漏写，作者插入前能看到
    let cliches: Vec<Value> = if matches!(mode, Mode::Draft | Mode::Rewrite | Mode::Chat) {
        archilore_narrative::lint_de_ai(&full)["issues"]
            .as_array()
            .into_iter()
            .flatten()
            .filter(|i| i["category"] == "cliche")
            .take(8)
            .map(|i| json!({"text": i["matchedText"], "suggestion": i["suggestion"]}))
            .collect()
    } else {
        Vec::new()
    };
    let record = json!({"cliches": cliches, "turnId":turn_id,"provider":provider,"modelId":request.model_id,"mode":mode.as_str(),"ttftMs":ttft,"totalMs":started.elapsed().as_millis() as u64,"usage":{"input":usage[0],"output":usage[1],"cacheRead":usage[2],"cacheWrite":usage[3]},"tools":traces,"omissions":omissions,"packet":provenance,"contextLevel":packet.level,"retriedAfterContextExceeded":retried,"status":status,"error":error,"proposals":metadata["proposals"],"locationProposals":metadata["locationProposals"],"foreshadowingProposals":metadata["foreshadowingProposals"],"outlineDeletions":metadata["outlineDeletions"],"entryProposals":metadata["entryProposals"],"stateProposals":metadata["stateProposals"],"outlineChanges":metadata["outlineChanges"],"skillsUsed":skills_used});
    metadata["turn"] = record.clone();
    metadata["isPaused"] = json!(status == "paused");
    metadata["omissions"] = record["omissions"].clone();
    drafts().lock().map_err(|_| "草稿状态锁不可用")?.insert(
        request.session_id.clone(),
        PendingDraft {
            library: library.clone(),
            message_id: original.map(|m| m.id),
            parent_id: parent,
            content: full.clone(),
            metadata,
        },
    );
    active.saved = false;
    let assistant = save_draft(&request.session_id)?.ok_or("伴写草稿未找到")?;
    active.saved = true;
    library
        .prune_tool_results(&request.session_id, 2)
        .map_err(|e| e.to_string())?;
    emit(
        json!({"type":"done","turnId":turn_id,"sessionId":request.session_id,"status":status,"error":error}),
    );
    Ok(
        json!({"status":status,"userMessage":user_message,"assistantMessage":assistant,"fullOutput":full,"turn":record}),
    )
}

fn fetched_label(tool: &str, args: Option<&Value>, result: &Value) -> Option<String> {
    // 预算耗尽仅返回 notice、未实际取回材料时不计入 fetched
    if result.get("notice").is_some() && result.as_object().is_some_and(|o| o.len() == 1) {
        return None;
    }
    let arg = |k: &str| {
        args.and_then(|a| a.get(k))
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
    };
    match tool {
        "get_lore" => {
            if result["found"] == json!(false) {
                return None;
            }
            result["entry"]["name"]
                .as_str()
                .or_else(|| arg("name"))
                .map(str::to_string)
        }
        "read_chapter" => result["title"]
            .as_str()
            .or_else(|| arg("nodeId"))
            .map(str::to_string),
        "get_outline" => Some(
            result["volume"]["title"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("全书大纲")
                .to_string(),
        ),
        "search_manuscript" => arg("query").map(|q| format!("正文「{q}」")),
        "search_lore" => arg("query").map(|q| format!("设定「{q}」")),
        "get_state" => result["subject"]
            .as_str()
            .or_else(|| arg("subject"))
            .map(|s| format!("{s}状态")),
        "use_skill" => result["name"]
            .as_str()
            .or_else(|| arg("name"))
            .map(str::to_string),
        "read_skill_file" => match (arg("name"), arg("path")) {
            (Some(n), Some(p)) => Some(format!("{n}/{p}")),
            (Some(n), None) => Some(n.to_string()),
            _ => None,
        },
        _ => None,
    }
}

fn join_continuation(base: &str, extra: &str) -> String {
    let terminal = base.ends_with(['。', '？', '！', '…', '\n', '”', '」', '』']);
    let glue =
        if !base.is_empty() && !extra.is_empty() && terminal && !extra.starts_with(['\r', '\n']) {
            "\n\n"
        } else {
            ""
        };
    format!("{base}{glue}{extra}")
}

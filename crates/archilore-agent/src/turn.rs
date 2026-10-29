use crate::context::{estimate_tokens, prepare_context};
use archilore_library::{walk_active_path, Library};
use archilore_models::{completion_model, model_limits, redact_error};
use archilore_narrative::cowrite_tools;
use futures::StreamExt;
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

#[derive(Clone)]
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
    let prompt = if original.is_some() {
        format!("接着以下草稿继续写，不重复已有句子，不解释续写指令：\n{base}")
    } else {
        request.prompt.clone()
    };
    if prompt.trim().is_empty() {
        return Err("请输入本轮创作要求".into());
    }
    let provider = archilore_secrets::normalize_provider(&request.provider);
    let (input_budget, output_budget) = model_limits(&provider, &request.model_id);
    let tools = cowrite_tools(
        library.clone(),
        &request.project_id,
        Some(archilore_models::ModelConfig {
            provider: provider.clone(),
            model: request.model_id.clone(),
            key: request.api_key.clone(),
            base: request.base_url.clone(),
        }),
    );
    let tool_tokens: usize = tools
        .iter()
        .map(|tool| estimate_tokens(&tool.definition().parameters.to_string()))
        .sum();
    let budget = input_budget.saturating_sub(tool_tokens + 256);
    let mut context = prepare_context(
        &library,
        &request.project_id,
        active_node,
        &history,
        &prompt,
        budget,
    )?;
    let user_message = if original.is_none() {
        Some(
            library
                .append_message(
                    &request.session_id,
                    history.last().map(|m| m.id.as_str()),
                    "user",
                    &request.prompt,
                    &json!({}),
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
    ] {
        if !metadata[key].is_array() {
            metadata[key] = json!([]);
        }
    }
    let mut text = String::new();
    let mut ttft = None;
    let mut traces: Vec<Value> = Vec::new();
    let mut tool_starts = HashMap::new();
    let mut usage = [0u64; 4];
    let mut status = "completed";
    let mut error = None;
    let mut retried = false;
    loop {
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
        let agent = AgentBuilder::new(model)
            .provider_option(
                rig::providers::openai::extension::OpenAiOptions::default().store(false),
            )
            .preamble(&context.preamble)
            .dynamic_tools(tools.clone())
            .max_tokens(output_budget as u64)
            .default_max_turns(8)
            .build();
        let mut stream = agent.prompt(&context.prompt).stream();
        let mut retry = false;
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
                    tool_starts.insert(tool_call.id.to_string(), Instant::now());
                    emit(
                        json!({"type":"tool","turnId":turn_id,"sessionId":request.session_id,"label":name,"phase":"start"}),
                    );
                }
                Ok(MultiTurnStreamItem::ToolResult { tool_result }) => {
                    let name = tool_result.name.to_string();
                    let id = tool_result.call.to_string();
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
                            let proposal = match name.as_str() {
                                "propose_character" if result["isNew"] == true => {
                                    Some(("character", "proposals", result["proposal"].clone()))
                                }
                                "propose_location" if result["isNew"] == true => Some((
                                    "location",
                                    "locationProposals",
                                    result["proposal"].clone(),
                                )),
                                "record_foreshadowing" => Some((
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
                    usage[0] += call.usage.input_tokens.unwrap_or(0);
                    usage[1] += call.usage.output_tokens.unwrap_or(0);
                    usage[2] += call.usage.cached_input_tokens.unwrap_or(0);
                    usage[3] += call.usage.cache_creation_input_tokens.unwrap_or(0);
                }
                Ok(_) => {}
                Err(err) => {
                    let reason = redact_error(&err.to_string(), &request.api_key);
                    if !retried && text.is_empty() && traces.is_empty() && context_exceeded(&reason)
                    {
                        retry = true;
                    } else {
                        status = "error";
                        error = Some(reason);
                    }
                    break;
                }
            }
        }
        if retry {
            retried = true;
            let previous_omissions = context.omissions.clone();
            match prepare_context(
                &library,
                &request.project_id,
                active_node,
                &history,
                &prompt,
                budget / 2,
            ) {
                Ok(mut reduced) => {
                    reduced.omissions.extend(previous_omissions);
                    reduced
                        .omissions
                        .push("模型报告上下文过长，已压缩材料并重试一次".into());
                    context = reduced;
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
    let full = join_continuation(base, &text);
    let record = json!({"turnId":turn_id,"provider":provider,"modelId":request.model_id,"ttftMs":ttft,"totalMs":started.elapsed().as_millis() as u64,"usage":{"input":usage[0],"output":usage[1],"cacheRead":usage[2],"cacheWrite":usage[3]},"tools":traces,"omissions":context.omissions,"retriedAfterContextExceeded":retried,"status":status,"error":error,"proposals":metadata["proposals"],"locationProposals":metadata["locationProposals"],"foreshadowingProposals":metadata["foreshadowingProposals"],"outlineDeletions":metadata["outlineDeletions"]});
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
    if !context.folded.is_empty() {
        library
            .set_context_summary(&request.session_id, &context.folded)
            .map_err(|e| e.to_string())?;
    }
    emit(
        json!({"type":"done","turnId":turn_id,"sessionId":request.session_id,"status":status,"error":error}),
    );
    Ok(
        json!({"status":status,"userMessage":user_message,"assistantMessage":assistant,"fullOutput":full,"turn":record}),
    )
}

fn context_exceeded(error: &str) -> bool {
    let text = error.to_lowercase();
    [
        "context_length_exceeded",
        "maximum context length",
        "prompt is too long",
        "too many tokens",
        "context window",
    ]
    .iter()
    .any(|p| text.contains(p))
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

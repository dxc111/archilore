//! Archilore Writing Agent Eval Suite.
//!
//! Covers 7 core quality dimensions with deterministic fixtures and a local
//! mock OpenAI server (no external API keys required):
//! - A: Segmented Rewrite Integrity (no boundary duplication, streaming)
//! - B: Distill & Backfill Reliability (fallback isolation, fail-fast, mention hygiene)
//! - C: Turn Lifecycle & Truncation (FinishReason::Length, proposal history, skill error hygiene)
//! - D: Privacy & Provenance Transparency (`contextMode=never`, `provenance.fetched`)
//! - E: Cache Prefix Stability & Context Memory (cross-mode prefix, session summary, rule recall)
//! - F: Tool Governance & Chapter Check Quality (graceful budget truncation, schema overhead, check dedup/partial)
//! - G: Index Performance & Skill Hygiene (batch reindex speed, live mentions, no duplicate headings)
//!
//! Run the full scorecard:
//!   cargo test -p archilore-agent --test agent_eval -- scorecard_summary --nocapture

use archilore_agent::{
    backfill, backfill_estimate, build_packet, check_chapter, distill_chapter, plan_budget,
    run_turn, Budget, DistillOptions, Mode, ModelConfig, PacketInput, Tier, TurnRequest,
};
use archilore_library::{ChatSessionInput, Library, ProjectInput};
use archilore_models::ModelCaps;
use archilore_narrative::{cowrite_tools, ToolOptions};
use serde_json::{from_value, json, Value};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

static EVAL_LOCK: Mutex<()> = Mutex::new(());

struct EvalOutcome {
    id: &'static str,
    dimension: &'static str,
    title: &'static str,
    passed: bool,
    metric: String,
    detail: String,
}

impl EvalOutcome {
    fn pass(id: &'static str, dimension: &'static str, title: &'static str, metric: impl Into<String>) -> Self {
        Self {
            id,
            dimension,
            title,
            passed: true,
            metric: metric.into(),
            detail: String::new(),
        }
    }

    fn fail(
        id: &'static str,
        dimension: &'static str,
        title: &'static str,
        metric: impl Into<String>,
        detail: impl Into<String>,
    ) -> Self {
        Self {
            id,
            dimension,
            title,
            passed: false,
            metric: metric.into(),
            detail: detail.into(),
        }
    }
}

// ---------------------------------------------------------------------------
// Local Mock OpenAI Server Helpers
// ---------------------------------------------------------------------------

fn read_http_json(socket: &mut TcpStream) -> Value {
    socket
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let mut bytes = Vec::new();
    let mut buf = [0u8; 4096];
    loop {
        let n = socket.read(&mut buf).unwrap();
        assert!(n > 0, "unexpected EOF reading mock request");
        bytes.extend_from_slice(&buf[..n]);
        if let Some(pos) = bytes.windows(4).position(|w| w == b"\r\n\r\n") {
            let headers = String::from_utf8_lossy(&bytes[..pos]);
            let len = headers
                .lines()
                .find_map(|line| {
                    line.to_lowercase()
                        .strip_prefix("content-length:")
                        .map(|v| v.trim().parse::<usize>().unwrap())
                })
                .unwrap_or(0);
            if bytes.len() >= pos + 4 + len {
                return serde_json::from_slice(&bytes[pos + 4..pos + 4 + len]).unwrap();
            }
        }
    }
}

fn sse_chunk(delta: Value, finish: Value, usage: Option<Value>) -> String {
    let mut payload = json!({
        "id": "eval-chunk",
        "object": "chat.completion.chunk",
        "created": 0,
        "model": "fixture",
        "choices": [{"index": 0, "delta": delta, "finish_reason": finish}]
    });
    if let Some(u) = usage {
        payload["usage"] = u;
    }
    format!("data: {payload}\n\n")
}

fn send_sse(socket: &mut TcpStream, body: &str) {
    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = socket.write_all(header.as_bytes());
    let _ = socket.write_all(body.as_bytes());
}

fn send_sse_text(socket: &mut TcpStream, text: &str, finish_reason: &str, out_tokens: u64) {
    let body = format!(
        "{}{}data: [DONE]\n\n",
        sse_chunk(json!({"role": "assistant", "content": text}), Value::Null, None),
        sse_chunk(
            json!({}),
            json!(finish_reason),
            Some(json!({"prompt_tokens": 200, "completion_tokens": out_tokens, "total_tokens": 200 + out_tokens}))
        )
    );
    send_sse(socket, &body);
}

fn send_sse_tool_call(socket: &mut TcpStream, call_id: &str, name: &str, arguments: &str) {
    let body = format!(
        "{}{}data: [DONE]\n\n",
        sse_chunk(
            json!({
                "role": "assistant",
                "tool_calls": [{
                    "index": 0,
                    "id": call_id,
                    "type": "function",
                    "function": {"name": name, "arguments": arguments}
                }]
            }),
            Value::Null,
            None
        ),
        sse_chunk(json!({}), json!("tool_calls"), None)
    );
    send_sse(socket, &body);
}

fn send_json_reply(socket: &mut TcpStream, content: &str) {
    let reply = json!({
        "id": "eval-json",
        "object": "chat.completion",
        "created": 0,
        "model": "fixture",
        "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
        "usage": {"prompt_tokens": 120, "completion_tokens": 40, "total_tokens": 160}
    })
    .to_string();
    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        reply.len()
    );
    let _ = socket.write_all(header.as_bytes());
    let _ = socket.write_all(reply.as_bytes());
}

fn send_http_error(socket: &mut TcpStream, status: &str, body: &str) {
    let header = format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = socket.write_all(header.as_bytes());
    let _ = socket.write_all(body.as_bytes());
}

fn mock_server(
    max_requests: usize,
    handler: impl Fn(usize, Value, &mut TcpStream) + Send + 'static,
) -> (String, std::thread::JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/v1", listener.local_addr().unwrap());
    let worker = std::thread::spawn(move || {
        for i in 0..max_requests {
            let Ok((mut socket, _)) = listener.accept() else {
                break;
            };
            let body = read_http_json(&mut socket);
            handler(i, body, &mut socket);
        }
    });
    (url, worker)
}

fn base_fixture() -> (tempfile::TempDir, Arc<Library>, TurnRequest) {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("library.db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港评测集".into()),
            description: Some("港城调查员追查失踪船只与旧港秘密。".into()),
            template: Some("novel".into()),
            ..Default::default()
        })
        .unwrap();
    let session = lib
        .create_session(ChatSessionInput {
            project_id: Some(project.id.clone()),
            ..Default::default()
        })
        .unwrap();
    let req = TurnRequest {
        session_id: session.id,
        project_id: project.id,
        active_node_id: None,
        resume_message_id: None,
        prompt: "继续".into(),
        provider: "custom".into(),
        model_id: "fixture".into(),
        api_key: "sk-eval-secret".into(),
        base_url: String::new(),
        ..Default::default()
    };
    (dir, lib, req)
}

fn budget(input: usize) -> Budget {
    plan_budget(
        ModelCaps {
            window: (input * 2).max(8192),
            max_output: 8192,
            known: true,
        },
        Tier::Full,
        2048,
        Some(1.0),
        0,
    )
    .with_input(input)
}

// ---------------------------------------------------------------------------
// Dimension A: Segmented Rewrite Integrity
// ---------------------------------------------------------------------------

async fn probe_a1_rewrite_segments_no_duplication() -> EvalOutcome {
    let (root, lib, mut req) = base_fixture();
    archilore_secrets::update_model_profile(root.path(), "custom", "fixture", |p| {
        p.context_window = Some(9000);
    })
    .unwrap();
    let paras: Vec<String> = (0..12)
        .map(|i| format!("【段标P{i:02}】雨打在石板路上。{}", "雾".repeat(160)))
        .collect();
    let selection = paras.join("\n\n");
    let captured_selections = Arc::new(Mutex::new(Vec::<String>::new()));
    let cap = captured_selections.clone();
    let (url, _worker) = mock_server(16, move |_i, body, socket| {
        let user_msg = body["messages"]
            .as_array()
            .and_then(|arr| arr.last())
            .and_then(|m| m["content"].as_str())
            .unwrap_or("")
            .to_string();
        // Extract the 【选段】 section so we check what the model was asked to rewrite
        let sel_part = user_msg
            .split("【选段】\n")
            .nth(1)
            .and_then(|s| s.split("\n\n【作者的话】").next())
            .unwrap_or("")
            .to_string();
        let markers: Vec<String> = (0..12)
            .map(|idx| format!("【段标P{idx:02}】"))
            .filter(|m| sel_part.contains(m.as_str()))
            .collect();
        cap.lock().unwrap().push(sel_part);
        let rewritten = markers
            .iter()
            .map(|m| format!("改写后的{m}完成。"))
            .collect::<Vec<_>>()
            .join("\n\n");
        // Support both SSE (if streaming) and JSON (if non-streaming)
        if body["stream"] == json!(true) {
            send_sse_text(socket, &rewritten, "stop", 40);
        } else {
            send_json_reply(socket, &rewritten);
        }
    });
    req.base_url = url;
    req.mode = Some("rewrite".into());
    req.selection = Some(selection);
    req.prompt = "改得更简练".into();
    let result = match run_turn(lib, req, |_| {}).await {
        Ok(r) => r,
        Err(e) => {
            return EvalOutcome::fail(
                "A1",
                "Rewrite",
                "分段改写不重复边界段落",
                "error",
                format!("run_turn failed: {e}"),
            )
        }
    };
    let output = result["fullOutput"].as_str().unwrap_or("");
    let seg_count = captured_selections.lock().unwrap().len();
    let mut duplicates = Vec::new();
    let mut missing = Vec::new();
    for idx in 0..12 {
        let marker = format!("【段标P{idx:02}】");
        let count = output.matches(&marker).count();
        if count > 1 {
            duplicates.push(format!("P{idx:02}x{count}"));
        } else if count == 0 {
            missing.push(format!("P{idx:02}"));
        }
    }
    if seg_count <= 1 {
        return EvalOutcome::fail(
            "A1",
            "Rewrite",
            "分段改写不重复边界段落",
            format!("{seg_count} segments"),
            "selection did not trigger segmentation",
        );
    }
    if !duplicates.is_empty() || !missing.is_empty() {
        return EvalOutcome::fail(
            "A1",
            "Rewrite",
            "分段改写不重复边界段落",
            format!("{seg_count} segs, dup={}, miss={}", duplicates.len(), missing.len()),
            format!("duplicates={duplicates:?}, missing={missing:?}"),
        );
    }
    EvalOutcome::pass(
        "A1",
        "Rewrite",
        "分段改写不重复边界段落",
        format!("{seg_count} segments, 12/12 unique"),
    )
}

// ---------------------------------------------------------------------------
// Dimension B: Distill & Backfill Reliability
// ---------------------------------------------------------------------------

async fn probe_b1_distill_fallback_not_fresh() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let ch = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch.id,
        from_value(json!([{"id": "b1", "content": "<p>林霜在码头发现一具无名尸身，手里攥着半枚铜钥匙。</p>"}]))
            .unwrap(),
    )
    .unwrap();
    let report = distill_chapter(
        &lib,
        &req.project_id,
        &ch.id,
        Err("暂时离线".into()),
        DistillOptions { proposals: true },
    )
    .await
    .unwrap();
    assert_eq!(report["usedFallback"], true);
    let est = backfill_estimate(&lib, &req.project_id).unwrap();
    let remaining = est["chapters"].as_u64().unwrap_or(0);
    if remaining == 0 {
        return EvalOutcome::fail(
            "B1",
            "Distill",
            "离线兜底摘要不锁死后续补摘要",
            "remaining=0 (locked!)",
            "fallback summary stamped with real source_hash so backfill skips it forever",
        );
    }
    EvalOutcome::pass(
        "B1",
        "Distill",
        "离线兜底摘要不锁死后续补摘要",
        format!("remaining={remaining} (retryable)"),
    )
}

async fn probe_b2_backfill_stops_on_model_error() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let mut ids = Vec::new();
    for i in 1..=3 {
        let ch = lib
            .create_outline_node(
                from_value(json!({"projectId": req.project_id, "title": format!("第{i}章"), "level": "chapter", "order": i}))
                    .unwrap(),
            )
            .unwrap();
        lib.save_blocks(
            &req.project_id,
            &ch.id,
            from_value(json!([{"id": format!("b{i}"), "content": format!("<p>第{i}章正文内容，林霜沿着码头向北追查。</p>")}]))
                .unwrap(),
        )
        .unwrap();
        ids.push(ch.id);
    }
    let (url, _worker) = mock_server(4, |i, _body, socket| {
        if i == 0 {
            send_json_reply(
                socket,
                &json!({"summary":"第一章：林霜在码头开始追查。","brief":"码头开始追查","keyEvents":[],"stateChanges":[],"threads":[],"people":[]}).to_string(),
            );
        } else {
            send_http_error(socket, "429 Too Many Requests", r#"{"error":{"message":"rate limited"}}"#);
        }
    });
    let model = ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-eval".into(),
        base: url,
    };
    let cancel = AtomicBool::new(false);
    let res = backfill(&lib, &req.project_id, Ok(model), &cancel, |_, _, _| {}).await;
    let summaries = lib.rolling_summaries(&req.project_id).unwrap();
    if res.is_ok() {
        return EvalOutcome::fail(
            "B2",
            "Distill",
            "整理前情遇限流/错误中止而非刷兜底",
            format!("Ok with {} summaries written", summaries.len()),
            "backfill silently swallowed 429 and overwrote remaining chapters with offline fallback",
        );
    }
    if summaries.len() != 1 {
        return EvalOutcome::fail(
            "B2",
            "Distill",
            "整理前情遇限流/错误中止而非刷兜底",
            format!("{} summaries written", summaries.len()),
            "expected exactly 1 completed summary before stopping",
        );
    }
    EvalOutcome::pass(
        "B2",
        "Distill",
        "整理前情遇限流/错误中止而非刷兜底",
        "aborted on ch2 429, kept ch1",
    )
}

async fn probe_b3_backfill_no_mention_flood() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let ch = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch.id,
        from_value(json!([{"id": "b1", "content": "<p>路人甲和路人乙在码头争吵。</p>"}])).unwrap(),
    )
    .unwrap();
    let (url, _worker) = mock_server(2, |_i, _body, socket| {
        send_json_reply(
            socket,
            &json!({"summary":"路人甲乙在码头争吵。","brief":"码头争吵","keyEvents":[],"stateChanges":[],"threads":[],"people":["路人甲","路人乙"]}).to_string(),
        );
    });
    let model = ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-eval".into(),
        base: url,
    };
    let cancel = AtomicBool::new(false);
    let _ = backfill(&lib, &req.project_id, Ok(model), &cancel, |_, _, _| {}).await;
    let mentions = lib.list_mentions(&req.project_id).unwrap();
    if !mentions.is_empty() {
        return EvalOutcome::fail(
            "B3",
            "Distill",
            "整理前情不向待确认称呼灌水",
            format!("{} pending mentions created", mentions.len()),
            "backfill ran note_mention even though DistillOptions.proposals == false",
        );
    }
    EvalOutcome::pass("B3", "Distill", "整理前情不向待确认称呼灌水", "0 mentions")
}

// ---------------------------------------------------------------------------
// Dimension C: Turn Lifecycle & Truncation
// ---------------------------------------------------------------------------

async fn probe_c1_truncation_by_finish_reason_length() -> EvalOutcome {
    let (_dir, lib, mut req) = base_fixture();
    let (url, worker) = mock_server(1, |_i, _body, socket| {
        // Server stops with finish_reason="length" at only 120 tokens, far below budget.output (8192)
        send_sse_text(socket, "林霜推开门，看见桌上的信封已经", "length", 120);
    });
    req.base_url = url;
    req.mode = Some("draft".into());
    req.prompt = "续写一段".into();
    let result = run_turn(lib, req, |_| {}).await.unwrap();
    worker.join().unwrap();
    let status = result["status"].as_str().unwrap_or("");
    if status != "paused" {
        return EvalOutcome::fail(
            "C1",
            "Lifecycle",
            "按 FinishReason::Length 准确识别输出截断",
            format!("status={status}"),
            "server returned finish_reason=length at 120 tokens, but heuristic missed it",
        );
    }
    EvalOutcome::pass(
        "C1",
        "Lifecycle",
        "按 FinishReason::Length 准确识别输出截断",
        "status=paused on finish_reason=length",
    )
}

fn probe_c2_proposal_note_covers_new_kinds() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let u = lib
        .append_message(&req.session_id, None, "user", "帮我梳理新设定和下一章大纲", &json!({}))
        .unwrap();
    lib.append_message(
        &req.session_id,
        Some(&u.id),
        "assistant",
        "已整理好提议。",
        &json!({
            "entryProposals": [{"proposalId": "p1", "payload": {"name": "青灯会", "kind": "faction"}}],
            "stateProposals": [{"proposalId": "p2", "payload": {"subjectName": "林霜", "aspect": "伤病", "value": "左臂骨折"}}],
            "outlineChanges": [{"proposalId": "p3", "payload": {"op": "batch", "chapters": [{"title": "第二章 雾起"}, {"title": "第三章 沉船"}]}}]
        }),
    )
    .unwrap();
    let history = lib.active_path(&req.session_id).unwrap();
    let pkt = build_packet(
        &lib,
        &PacketInput {
            project_id: &req.project_id,
            node_id: None,
            mode: Mode::Chat,
            history: &history,
            request: "继续",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(49_152),
        0,
    )
    .unwrap();
    let assistant_hist = pkt
        .history
        .iter()
        .find(|(r, _)| r == "assistant")
        .map(|(_, c)| c.as_str())
        .unwrap_or("");
    let has_entry = assistant_hist.contains("青灯会");
    let has_state = assistant_hist.contains("林霜") && assistant_hist.contains("伤病");
    let has_outline = assistant_hist.contains("第二章 雾起");
    if !(has_entry && has_state && has_outline) {
        return EvalOutcome::fail(
            "C2",
            "Lifecycle",
            "多轮历史提议备注覆盖全部 7 类提议",
            format!("entry={has_entry}, state={has_state}, outline={has_outline}"),
            format!("assistant history was: {assistant_hist}"),
        );
    }
    EvalOutcome::pass(
        "C2",
        "Lifecycle",
        "多轮历史提议备注覆盖全部 7 类提议",
        "entry+state+outline all noted",
    )
}

async fn probe_c3_failed_use_skill_not_recorded() -> EvalOutcome {
    let (_dir, lib, mut req) = base_fixture();
    let (url, worker) = mock_server(2, |i, _body, socket| {
        if i == 0 {
            send_sse_tool_call(socket, "call_1", "use_skill", r#"{"name":"不存在的技法"}"#);
        } else {
            send_sse_text(socket, "好的，我直接继续写。", "stop", 20);
        }
    });
    req.base_url = url;
    req.mode = Some("chat".into());
    req.prompt = "写一段".into();
    let result = run_turn(lib, req, |_| {}).await.unwrap();
    worker.join().unwrap();
    let used = result["turn"]["skillsUsed"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    if !used.is_empty() {
        return EvalOutcome::fail(
            "C3",
            "Lifecycle",
            "失败的 use_skill 调用不污染 skillsUsed",
            format!("skillsUsed={used:?}"),
            "failed use_skill was recorded during ToolCall before ToolResult checked is_error",
        );
    }
    EvalOutcome::pass(
        "C3",
        "Lifecycle",
        "失败的 use_skill 调用不污染 skillsUsed",
        "skillsUsed=[]",
    )
}

// ---------------------------------------------------------------------------
// Dimension D: Privacy (`contextMode = never`) & Provenance Transparency
// ---------------------------------------------------------------------------

async fn probe_d1_context_mode_never_isolated_everywhere() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let ch1 = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    let ch2 = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第二章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    let secret_char = lib
        .create_character(json!({
            "projectId": req.project_id,
            "name": "幕后黑手",
            "summary": "大结局才揭晓的真凶",
            "contextMode": "never"
        }))
        .unwrap();
    let secret_entry = lib
        .create_entry(json!({
            "projectId": req.project_id,
            "kind": "item",
            "name": "终局密信",
            "summary": "隐藏设定",
            "contextMode": "never"
        }))
        .unwrap();
    lib.add_state(
        &req.project_id,
        &json!({
            "subjectKind": "character",
            "subjectId": secret_char["id"],
            "nodeId": ch1.id,
            "aspect": "所在",
            "value": "暗室"
        }),
    )
    .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch1.id,
        from_value(json!([{"id": "b1", "content": "<p>传闻幕后黑手拿走了终局密信。</p>"}])).unwrap(),
    )
    .unwrap();
    let tools = cowrite_tools(
        lib.clone(),
        &req.project_id,
        None,
        ToolOptions {
            current_node: Some(ch2.id.clone()),
            ..ToolOptions::default()
        },
    );
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    let get_lore = call("get_lore")
        .run(json!({"name": "幕后黑手"}))
        .await
        .unwrap();
    let leaked_get = get_lore.as_json().unwrap()["found"] != json!(false);
    let search_lore = call("search_lore")
        .run(json!({"query": "终局"}))
        .await
        .unwrap();
    let leaked_search = !search_lore.as_json().unwrap()["results"]
        .as_array()
        .unwrap()
        .is_empty();
    let leaked_state = call("get_state")
        .run(json!({"subject": "幕后黑手"}))
        .await
        .is_ok();
    let mentions = lib
        .mention_passages(
            &req.project_id,
            "character",
            secret_char["id"].as_str().unwrap(),
            Some(&ch2.id),
            5,
        )
        .unwrap();
    let leaked_index = !mentions.is_empty();
    let _ = secret_entry;
    if leaked_get || leaked_search || leaked_state || leaked_index {
        return EvalOutcome::fail(
            "D1",
            "Privacy",
            "contextMode=never 在工具与索引层全链路隔离",
            format!("get={leaked_get}, search={leaked_search}, state={leaked_state}, index={leaked_index}"),
            "items marked contextMode=never leaked via tools or mention index",
        );
    }
    EvalOutcome::pass(
        "D1",
        "Privacy",
        "contextMode=never 在工具与索引层全链路隔离",
        "0 leaks across 4 paths",
    )
}

async fn probe_d2_provenance_records_fetched_materials() -> EvalOutcome {
    let (_dir, lib, mut req) = base_fixture();
    lib.create_character(json!({
        "projectId": req.project_id,
        "name": "林霜",
        "summary": "港城调查员"
    }))
    .unwrap();
    let (url, worker) = mock_server(2, |i, _body, socket| {
        if i == 0 {
            send_sse_tool_call(socket, "call_lore", "get_lore", r#"{"name":"林霜"}"#);
        } else {
            send_sse_text(socket, "林霜是港城调查员。", "stop", 20);
        }
    });
    req.base_url = url;
    req.mode = Some("ask".into());
    req.prompt = "查一下她是谁".into();
    let result = run_turn(lib, req, |_| {}).await.unwrap();
    worker.join().unwrap();
    let fetched = result["turn"]["packet"]["fetched"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let recorded = fetched
        .iter()
        .any(|f| f["tool"] == "get_lore" && f["label"].as_str().unwrap_or("").contains("林霜"));
    if !recorded {
        return EvalOutcome::fail(
            "D2",
            "Provenance",
            "按需只读工具取材写入 provenance.fetched",
            format!("fetched={fetched:?}"),
            "provenance.fetched remained empty after get_lore succeeded",
        );
    }
    EvalOutcome::pass(
        "D2",
        "Provenance",
        "按需只读工具取材写入 provenance.fetched",
        format!("{} fetched item(s)", fetched.len()),
    )
}

// ---------------------------------------------------------------------------
// Dimension E: Cache Prefix Stability & Context Memory
// ---------------------------------------------------------------------------

fn probe_e1_cache_prefix_stable_across_modes_and_looks() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    lib.create_character(json!({
        "projectId": req.project_id,
        "name": "林霜",
        "summary": "调查员",
        "appearance": "青衣短发",
        "motivation": "追查沉船真相",
        "visualAnchorPrompt": "short hair, dark coat"
    }))
    .unwrap();
    let vol = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一卷", "level": "volume"}))
                .unwrap(),
        )
        .unwrap();
    let ch1 = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "parentId": vol.id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    let ch2 = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "parentId": vol.id, "title": "第二章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch1.id,
        from_value(json!([{"id": "b1", "content": "<p>雨夜码头灯火昏暗。</p>"}])).unwrap(),
    )
    .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch2.id,
        from_value(json!([{"id": "b2", "content": "<p>林霜站在门口。</p>"}])).unwrap(),
    )
    .unwrap();
    let make = |mode: Mode, prompt: &str| {
        build_packet(
            &lib,
            &PacketInput {
                project_id: &req.project_id,
                node_id: Some(&ch2.id),
                mode,
                history: &[],
                request: prompt,
                selection: None,
                cursor: None,
                fallback: None,
                attached: &[],
                draft_tail: None,
                tools: true,
                session_skills: &[],
            },
            &budget(49_152),
            0,
        )
        .unwrap()
    };
    let draft_plain = make(Mode::Draft, "接着写");
    let draft_looks = make(Mode::Draft, "描写她的外貌和穿着");
    let plan_pkt = make(Mode::Plan, "再规划两章");
    let short_looks_stable = draft_plain.system == draft_looks.system;
    let short_mode_stable = draft_plain.system == plan_pkt.system;
    let plan_has_outline = plan_pkt.final_user.contains("【大纲】")
        && plan_pkt.final_user.contains("第一卷（id：");
    if !(short_looks_stable && short_mode_stable && plan_has_outline) {
        return EvalOutcome::fail(
            "E1",
            "Cache",
            "跨模式与外貌提问保持 system 缓存前缀字节一致",
            format!("looks_stable={short_looks_stable}, mode_stable={short_mode_stable}, plan_outline_in_user={plan_has_outline}"),
            "system prefix mutated across mode switch or looks query",
        );
    }
    EvalOutcome::pass(
        "E1",
        "Cache",
        "跨模式与外貌提问保持 system 缓存前缀字节一致",
        "100% prefix match across Draft/Looks/Plan",
    )
}

fn probe_e2_session_context_summary_consumed() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    lib.set_context_summary(
        &req.session_id,
        "核心共识：第二卷结尾必须保留灯塔信号作为第三卷引子。",
    )
    .unwrap();
    let mut parent: Option<String> = None;
    for i in 0..10 {
        let u = lib
            .append_message(
                &req.session_id,
                parent.as_deref(),
                "user",
                &format!("第{i}轮讨论细节。"),
                &json!({}),
            )
            .unwrap();
        let a = lib
            .append_message(
                &req.session_id,
                Some(&u.id),
                "assistant",
                &format!("第{i}轮回复细节。"),
                &json!({}),
            )
            .unwrap();
        parent = Some(a.id);
    }
    let history = lib.active_path(&req.session_id).unwrap();
    let pkt = build_packet(
        &lib,
        &PacketInput {
            project_id: &req.project_id,
            node_id: None,
            mode: Mode::Chat,
            history: &history,
            request: "继续",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(49_152),
        0,
    )
    .unwrap();
    let joined: String = pkt.history.iter().map(|(_, c)| c.as_str()).collect();
    if !joined.contains("灯塔信号") {
        return EvalOutcome::fail(
            "E2",
            "Memory",
            "会话折叠消费 chat_sessions.context_summary",
            "summary unused",
            "chat_sessions.context_summary was ignored during conversation folding",
        );
    }
    EvalOutcome::pass(
        "E2",
        "Memory",
        "会话折叠消费 chat_sessions.context_summary",
        "context_summary injected into folded memo",
    )
}

fn probe_e3_auto_rule_keywords_and_l4_preservation() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    lib.create_axiom(json!({
        "projectId": req.project_id,
        "title": "铁律一",
        "content": "港城施放潮汐禁术必须付出双倍寿命代价",
        "contextMode": "auto"
    }))
    .unwrap();
    lib.create_axiom(json!({
        "projectId": req.project_id,
        "title": "世界根基",
        "content": "太阳落山后所有灯塔必须点亮",
        "contextMode": "always"
    }))
    .unwrap();
    let ch = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch.id,
        from_value(json!([{"id": "b1", "content": "<p>他准备施放潮汐禁术来挡住海浪。</p>"}]))
            .unwrap(),
    )
    .unwrap();
    // Auto rule should match via content keyword "潮汐禁术" even though prose doesn't say "铁律一"
    let l0 = build_packet(
        &lib,
        &PacketInput {
            project_id: &req.project_id,
            node_id: Some(&ch.id),
            mode: Mode::Draft,
            history: &[],
            request: "写他出手的一刻",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(49_152),
        0,
    )
    .unwrap();
    let auto_hit = l0.final_user.contains("铁律一") || l0.system.contains("铁律一");
    // At L4, an "always" rule with an abstract title ("世界根基") must NOT be silently dropped just because prose lacks "世界根基"
    let l4 = build_packet(
        &lib,
        &PacketInput {
            project_id: &req.project_id,
            node_id: Some(&ch.id),
            mode: Mode::Draft,
            history: &[],
            request: "写他出手的一刻",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(8192),
        4,
    )
    .unwrap();
    let always_kept_at_l4 = l4.system.contains("世界根基");
    if !(auto_hit && always_kept_at_l4) {
        return EvalOutcome::fail(
            "E3",
            "Rules",
            "自动规则关键词召回且 L4 保留核心常驻规则",
            format!("auto_hit={auto_hit}, always_at_l4={always_kept_at_l4}"),
            "abstract-titled rules missed by literal title substring matching",
        );
    }
    EvalOutcome::pass(
        "E3",
        "Rules",
        "自动规则关键词召回且 L4 保留核心常驻规则",
        "auto keyword hit + L4 always kept",
    )
}

// ---------------------------------------------------------------------------
// Dimension F: Tool Governance & Chapter Check Quality
// ---------------------------------------------------------------------------

async fn probe_f1_tool_budget_graceful_truncation() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let ch = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &ch.id,
        from_value(json!([{"id": "b1", "content": format!("<p>{}</p>", "海风吹过码头的木桩。".repeat(300))}]))
            .unwrap(),
    )
    .unwrap();
    // Remaining budget is 1500 chars, chapter page is 2500 chars: should truncate cleanly instead of discarding all 1500 chars!
    let tools = cowrite_tools(
        lib.clone(),
        &req.project_id,
        None,
        ToolOptions {
            read_budget_chars: 1_500,
            chapter_page_chars: 2_500,
            ..ToolOptions::default()
        },
    );
    let read_ch = tools
        .iter()
        .find(|t| t.name().as_str() == "read_chapter")
        .unwrap();
    let out = read_ch
        .run(json!({"nodeId": ch.id}))
        .await
        .unwrap();
    let val = out.as_json().unwrap();
    let has_text = val["text"]
        .as_str()
        .is_some_and(|t| t.chars().count() >= 400);
    if !has_text {
        return EvalOutcome::fail(
            "F1",
            "Tools",
            "只读工具超余量时优雅截断而非丢弃清零",
            format!("returned={}", val),
            "charge() discarded the entire 2500-char result despite 1500 chars remaining",
        );
    }
    EvalOutcome::pass(
        "F1",
        "Tools",
        "只读工具超余量时优雅截断而非丢弃清零",
        format!("truncated to {} chars", val["text"].as_str().unwrap().chars().count()),
    )
}

async fn probe_f2_rewrite_omits_unneeded_tool_schemas() -> EvalOutcome {
    let (_dir, lib, mut req) = base_fixture();
    let tool_count = Arc::new(Mutex::new(0usize));
    let tc = tool_count.clone();
    let (url, worker) = mock_server(1, move |_i, body, socket| {
        let count = body["tools"].as_array().map(|a| a.len()).unwrap_or(0);
        *tc.lock().unwrap() = count;
        send_sse_text(socket, "她抬眼看向窗外。", "stop", 15);
    });
    req.base_url = url;
    req.mode = Some("rewrite".into());
    req.selection = Some("她眼中闪过一丝复杂的神色，深吸一口气望向窗外。".into());
    req.prompt = "去套话".into();
    let _ = run_turn(lib, req, |_| {}).await.unwrap();
    worker.join().unwrap();
    let count = *tool_count.lock().unwrap();
    if count > 2 {
        return EvalOutcome::fail(
            "F2",
            "Tools",
            "改写模式不携带 16 个无关工具 Schema",
            format!("{count} tools sent"),
            "Mode::Rewrite sent all 16 tool definitions despite disallowing 14 of them",
        );
    }
    EvalOutcome::pass(
        "F2",
        "Tools",
        "改写模式不携带 16 个无关工具 Schema",
        format!("{count} tools sent"),
    )
}

async fn probe_f3_check_chapter_budget_dedup_and_partial() -> EvalOutcome {
    let (root, lib, req) = base_fixture();
    archilore_secrets::update_model_profile(root.path(), "custom", "fixture", |p| {
        p.context_window = Some(9000);
    })
    .unwrap();
    let ch = lib
        .create_outline_node(
            from_value(json!({"projectId": req.project_id, "title": "第一章", "level": "chapter"}))
                .unwrap(),
        )
        .unwrap();
    // Put lots of prose in the chapter itself AND 12 characters referenced by the chapter
    let mut prose = String::new();
    for i in 0..12 {
        lib.create_character(json!({
            "projectId": req.project_id,
            "name": format!("人物甲{i:02}"),
            "summary": format!("人物甲{i:02}的详细设定简介，负责守卫旧港灯塔。"),
            "constraints": ["不能离开旧港"]
        }))
        .unwrap();
        prose.push_str(&format!("人物甲{i:02}在午夜出发。"));
    }
    let long_prose = (0..45)
        .map(|i| format!("第{i}段：{prose}{}", "夜色沉沉。".repeat(35)))
        .collect::<Vec<_>>()
        .join("\n\n");
    lib.save_blocks(
        &req.project_id,
        &ch.id,
        from_value(json!([{"id": "b1", "content": format!("<p>{long_prose}</p>")}])).unwrap(),
    )
    .unwrap();

    // Case 1: Two distinct conflict types on the SAME quote must both survive dedup
    let ref_saw_all_chars = Arc::new(Mutex::new(0usize));
    let seen = ref_saw_all_chars.clone();
    let (url, _worker) = mock_server(16, move |i, body, socket| {
        if i == 0 {
            let text = body.to_string();
            let count = (0..12)
                .filter(|k| text.contains(&format!("【人物】人物甲{k:02}")))
                .count();
            *seen.lock().unwrap() = count;
            // Return 2 distinct violation types on the SAME quote
            send_json_reply(
                socket,
                &json!({"violations": [
                    {"type": "timeline", "severity": "error", "message": "时间线冲突：昨日还是白天", "rule": "时间线", "suggestion": "改为次日", "quote": "人物甲00在午夜出发。"},
                    {"type": "character", "severity": "error", "message": "人物状态冲突：腿伤未愈", "rule": "人物甲00", "suggestion": "坐车出发", "quote": "人物甲00在午夜出发。"}
                ]})
                .to_string(),
            );
        } else {
            // Segment 2 fails with 500: segment 1's verified findings must be preserved!
            send_http_error(socket, "500 Internal Server Error", r#"{"error":{"message":"boom"}}"#);
        }
    });
    let model = ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-eval".into(),
        base: url,
    };
    let res = check_chapter(&lib, &req.project_id, Some(&ch.id), &long_prose, Ok(model))
        .await
        .unwrap();
    let cards_included = *ref_saw_all_chars.lock().unwrap();
    let violations = res["violations"].as_array().cloned().unwrap_or_default();
    let kept_both_types = violations.len() == 2;
    let preserved_partial = res["usedFallback"] == json!(false) && res["partialError"].is_string();
    if !(cards_included == 12 && kept_both_types && preserved_partial) {
        return EvalOutcome::fail(
            "F3",
            "Check",
            "章末核对结构化取材、同句异类不误去重、分段容错",
            format!("cards={cards_included}/12, violations={}, usedFallback={}", violations.len(), res["usedFallback"]),
            format!("result={res}"),
        );
    }
    EvalOutcome::pass(
        "F3",
        "Check",
        "章末核对结构化取材、同句异类不误去重、分段容错",
        format!("cards=12/12, 2/2 distinct findings preserved on partial error"),
    )
}

// ---------------------------------------------------------------------------
// Dimension G: Index Performance & Skill Hygiene
// ---------------------------------------------------------------------------

async fn probe_g1_index_speed_and_live_mentions() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let mut chapters = Vec::new();
    for i in 0..80 {
        let ch = lib
            .create_outline_node(
                from_value(json!({"projectId": req.project_id, "title": format!("第{}章", i + 1), "level": "chapter", "order": i}))
                    .unwrap(),
            )
            .unwrap();
        let filler = "潮水拍打着旧码头的木桩，远处的雾灯忽明忽暗，渔船在风浪里起伏不定。".repeat(8);
        let body = if i == 5 {
            format!("<p>沈默在旧船坞里藏下了一把生锈的信号枪。</p><p>{filler}</p>")
        } else {
            format!("<p>第{}章的日常海港描写，雾气笼罩着码头。{filler}</p>", i + 1)
        };
        lib.save_blocks(
            &req.project_id,
            &ch.id,
            from_value(json!([{"id": format!("b{i}"), "content": body}])).unwrap(),
        )
        .unwrap();
        chapters.push(ch.id);
    }
    // Add a new character AFTER prose was written
    let _person = lib
        .create_character(json!({
            "projectId": req.project_id,
            "name": "沈默",
            "summary": "老船工"
        }))
        .unwrap();

    // Measure ensure_indexed latency when only names changed
    let t0 = Instant::now();
    let _reindexed = lib.ensure_indexed(&req.project_id).unwrap();
    let elapsed_ms = t0.elapsed().as_millis();

    // Also test adding ANOTHER character and immediately running build_packet (without calling ensure_indexed manually)
    let _late = lib
        .create_character(json!({
            "projectId": req.project_id,
            "name": "信号枪",
            "summary": "生锈的信号枪"
        }))
        .unwrap();
    let pkt = build_packet(
        &lib,
        &PacketInput {
            project_id: &req.project_id,
            node_id: Some(&chapters[79]),
            mode: Mode::Draft,
            history: &[],
            request: "他想起了信号枪",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(49_152),
        0,
    )
    .unwrap();
    let live_hit = pkt.final_user.contains("旧船坞里藏下了一把生锈的信号枪");
    if !live_hit || elapsed_ms > 400 {
        return EvalOutcome::fail(
            "G1",
            "Index",
            "改名后索引批量刷新速度与回合内即时提及命中",
            format!("reindex={elapsed_ms}ms, live_hit={live_hit}"),
            "either reindex was too slow (>400ms) or newly created entity missed R-layer mentions before reopen",
        );
    }
    EvalOutcome::pass(
        "G1",
        "Index",
        "改名后索引批量刷新速度与回合内即时提及命中",
        format!("reindex={elapsed_ms}ms, live_hit=true"),
    )
}

fn probe_g2_skill_body_no_duplicate_heading() -> EvalOutcome {
    let (_dir, lib, req) = base_fixture();
    let opened = lib.open_project(&req.project_id).unwrap().unwrap();
    let mut settings = opened.project.settings.clone();
    settings["skills"] = json!([{"name": "去套话", "mode": "always"}]);
    lib.save_project(ProjectInput {
        id: Some(req.project_id.clone()),
        settings: Some(settings),
        ..Default::default()
    })
    .unwrap();
    let pkt = build_packet(
        &lib,
        &PacketInput {
            project_id: &req.project_id,
            node_id: None,
            mode: Mode::Draft,
            history: &[],
            request: "继续",
            selection: None,
            cursor: None,
            fallback: None,
            attached: &[],
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(49_152),
        0,
    )
    .unwrap();
    if pkt.system.contains("### 去套话\n# 去套话") {
        return EvalOutcome::fail(
            "G2",
            "Skills",
            "技法包正文不产生重复标题",
            "duplicate '# 去套话' under '### 去套话'",
            "always_skills duplicated the top-level heading from SKILL.md",
        );
    }
    EvalOutcome::pass(
        "G2",
        "Skills",
        "技法包正文不产生重复标题",
        "clean heading",
    )
}

// ---------------------------------------------------------------------------
// Scorecard & Individual Eval Tests
// ---------------------------------------------------------------------------

async fn run_all_probes() -> Vec<EvalOutcome> {
    vec![
        probe_a1_rewrite_segments_no_duplication().await,
        probe_b1_distill_fallback_not_fresh().await,
        probe_b2_backfill_stops_on_model_error().await,
        probe_b3_backfill_no_mention_flood().await,
        probe_c1_truncation_by_finish_reason_length().await,
        probe_c2_proposal_note_covers_new_kinds(),
        probe_c3_failed_use_skill_not_recorded().await,
        probe_d1_context_mode_never_isolated_everywhere().await,
        probe_d2_provenance_records_fetched_materials().await,
        probe_e1_cache_prefix_stable_across_modes_and_looks(),
        probe_e2_session_context_summary_consumed(),
        probe_e3_auto_rule_keywords_and_l4_preservation(),
        probe_f1_tool_budget_graceful_truncation().await,
        probe_f2_rewrite_omits_unneeded_tool_schemas().await,
        probe_f3_check_chapter_budget_dedup_and_partial().await,
        probe_g1_index_speed_and_live_mentions().await,
        probe_g2_skill_body_no_duplicate_heading(),
    ]
}

#[tokio::test]
async fn scorecard_summary() {
    let _guard = EVAL_LOCK.lock().unwrap();
    let results = run_all_probes().await;
    let passed = results.iter().filter(|r| r.passed).count();
    let total = results.len();
    println!("\n================ Archilore Writing Agent Eval Scorecard ================");
    println!("{:<4} {:<10} {:<6} {:<30} {}", "ID", "DIM", "STATE", "METRIC", "CASE");
    println!("{}", "-".repeat(92));
    for r in &results {
        println!(
            "{:<4} {:<10} {:<6} {:<30} {}",
            r.id,
            r.dimension,
            if r.passed { "PASS" } else { "FAIL" },
            r.metric,
            r.title
        );
        if !r.passed && !r.detail.is_empty() {
            println!("     └─ {}", r.detail);
        }
    }
    println!("{}", "=".repeat(92));
    println!("TOTAL SCORE: {passed}/{total} ({:.1}%)\n", (passed as f64 / total as f64) * 100.0);
    assert_eq!(passed, total, "Eval suite score {passed}/{total} < 100%");
}

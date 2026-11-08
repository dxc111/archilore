static TURN_TEST_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
use archilore_agent::{abort_turn, run_turn, TurnRequest};
use archilore_library::{ChatSessionInput, Library, ProjectInput};
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    sync::Arc,
    time::{Duration, Instant},
};

fn request(socket: &mut TcpStream) -> Value {
    socket
        .set_read_timeout(Some(Duration::from_secs(5)))
        .unwrap();
    let mut bytes = Vec::new();
    let mut buf = [0; 4096];
    loop {
        let n = socket.read(&mut buf).unwrap();
        assert!(n > 0);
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
                .unwrap();
            if bytes.len() >= pos + 4 + len {
                return serde_json::from_slice(&bytes[pos + 4..pos + 4 + len]).unwrap();
            }
        }
    }
}

fn chunk(delta: Value, finish: Value) -> String {
    format!(
        "data: {}\n\n",
        json!({"id":"fixture","object":"chat.completion.chunk","created":0,"model":"fixture","choices":[{"index":0,"delta":delta,"finish_reason":finish}]})
    )
}

fn complete(socket: &mut TcpStream, text: &str) {
    let body = format!(
        "{}{}data: [DONE]\n\n",
        chunk(json!({"role":"assistant","content":text}), Value::Null),
        chunk(json!({}), json!("stop"))
    );
    write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
}

fn server(
    count: usize,
    handler: impl Fn(usize, Value, &mut TcpStream) + Send + 'static,
) -> (String, std::thread::JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/v1", listener.local_addr().unwrap());
    let worker = std::thread::spawn(move || {
        for i in 0..count {
            let (mut socket, _) = listener.accept().unwrap();
            let body = request(&mut socket);
            handler(i, body, &mut socket);
        }
    });
    (url, worker)
}

fn fixture() -> (tempfile::TempDir, Arc<Library>, TurnRequest) {
    let root = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&root.path().join("library.db"), root.path().into()).unwrap());
    let project = lib
        .create_project(ProjectInput {
            name: Some("合成试稿".into()),
            ..Default::default()
        })
        .unwrap();
    let session = lib
        .create_session(ChatSessionInput {
            project_id: Some(project.id.clone()),
            ..Default::default()
        })
        .unwrap();
    let request = TurnRequest {
        session_id: session.id,
        project_id: project.id,
        active_node_id: None,
        resume_message_id: None,
        prompt: "写一小段".into(),
        provider: "custom".into(),
        model_id: "fixture".into(),
        api_key: "sk-test-secret".into(),
        base_url: String::new(),
        ..Default::default()
    };
    (root, lib, request)
}

#[tokio::test]
async fn long_session_and_chapter_memory_include_latest_events_in_real_model_requests() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, req) = fixture();
    let content = format!(
        "开场约定。{}最后确认：信已归还，旅人仍然活着。",
        "早期讨论。".repeat(4000)
    );
    let user = lib
        .append_message(&req.session_id, None, "user", "不要让旅人死亡", &json!({}))
        .unwrap();
    lib.append_message(
        &req.session_id,
        Some(&user.id),
        "assistant",
        &content,
        &json!({}),
    )
    .unwrap();
    let n = lib
        .create_outline_node(
            serde_json::from_value(json!({"projectId":req.project_id,"level":"chapter"})).unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &n.id,
        serde_json::from_value(json!([{"id":"b","content":content}])).unwrap(),
    )
    .unwrap();
    // 1 session memo, then the chapter in two segments and one merge.
    let (url, worker) = server(4, |i, body, socket| {
        let prompt = body["messages"].to_string();
        let content = match i {
            0 => {
                assert!(prompt.contains("最后确认：信已归还，旅人仍然活着。"));
                assert!(prompt.contains("中间内容因预算省略"));
                json!({"summary":"会话备忘","keyEvents":[]})
            }
            1 => {
                assert!(prompt.contains("第 1/2 段"));
                json!({"summary":"前半","brief":"前半"})
            }
            2 => {
                assert!(prompt.contains("第 2/2 段"));
                assert!(
                    prompt.contains("最后确认：信已归还，旅人仍然活着。"),
                    "the ending is read whole"
                );
                json!({"summary":"后半","brief":"后半"})
            }
            _ => {
                assert!(prompt.contains("前半") && prompt.contains("后半"));
                json!({"summary":"信已归还，旅人活着","brief":"还信"})
            }
        }
        .to_string();
        let reply=json!({"id":"summary","object":"chat.completion","created":0,"model":"fixture","choices":[{"index":0,"message":{"role":"assistant","content":content},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":110}}).to_string();
        write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",reply.len()).unwrap();
    });
    let model = archilore_agent::ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-test-secret".into(),
        base: url,
    };
    let result = archilore_agent::metabolize_session(&lib, &req.session_id, Ok(model.clone()))
        .await
        .unwrap();
    assert_eq!(result["digest"]["usedFallback"], false);
    let report = archilore_agent::distill_chapter(
        &lib,
        &req.project_id,
        &n.id,
        Ok(model),
        archilore_agent::DistillOptions { proposals: true },
    )
    .await
    .unwrap();
    assert_eq!(report["usedFallback"], false, "{report}");
    assert_eq!(
        lib.require_node(&req.project_id, &n.id)
            .unwrap()
            .ai_summary
            .as_deref(),
        Some("信已归还，旅人活着")
    );
    assert!(lib.list_characters(&req.project_id).unwrap().is_empty());
    worker.join().unwrap();
}

#[tokio::test]
async fn people_missing_from_the_cast_become_names_to_confirm() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, req) = fixture();
    lib.create_character(json!({"projectId": req.project_id, "name": "林霜"}))
        .unwrap();
    let n = lib
        .create_outline_node(
            serde_json::from_value(json!({"projectId":req.project_id,"level":"chapter"})).unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &req.project_id,
        &n.id,
        serde_json::from_value(json!([{"id":"b","content":"老周把空茶盏推到林霜面前。"}])).unwrap(),
    )
    .unwrap();
    // 真机上 gpt-4o-mini 曾漏掉新人物：只在状态变化里写到老周，出场人物里也没列全
    let (url, worker) = server(1, |_, _, socket| {
        let content = json!({
            "summary": "林霜在茶楼见到老周",
            "brief": "茶楼相见",
            "stateChanges": [
                {"subject": "老周", "aspect": "已知", "value": "认出林霜", "evidence": "老周把空茶盏推到林霜面前"},
                {"subject": "林霜", "aspect": "所在", "value": "雾港茶楼", "evidence": "推到林霜面前"}
            ],
            "people": ["林霜", "老三"]
        })
        .to_string();
        let reply=json!({"id":"summary","object":"chat.completion","created":0,"model":"fixture","choices":[{"index":0,"message":{"role":"assistant","content":content},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":110}}).to_string();
        write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",reply.len()).unwrap();
    });
    let model = archilore_agent::ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-test-secret".into(),
        base: url,
    };
    let report = archilore_agent::distill_chapter(
        &lib,
        &req.project_id,
        &n.id,
        Ok(model),
        archilore_agent::DistillOptions { proposals: true },
    )
    .await
    .unwrap();
    worker.join().unwrap();
    assert_eq!(report["proposals"], 1, "only the known person gets a state proposal: {report}");
    assert_eq!(report["newNames"], 2, "{report}");
    let mut names: Vec<String> = lib
        .list_mentions(&req.project_id)
        .unwrap()
        .iter()
        .map(|m| m["name"].as_str().unwrap().to_string())
        .collect();
    names.sort();
    assert_eq!(names, ["老三", "老周"], "known 林霜 is not asked about again");
    assert_eq!(lib.list_characters(&req.project_id).unwrap().len(), 1, "nothing is written to the cast");
}

#[tokio::test]
async fn anthropic_custom_model_sends_an_explicit_output_budget() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (url, worker) = server(1, |_, body, socket| {
        assert_eq!(body["model"], "proxy-model-alias");
        assert!(body["max_tokens"].as_u64().unwrap() > 0);
        let reply=json!({"id":"msg_fixture","type":"message","role":"assistant","model":"proxy-model-alias","content":[{"type":"text","text":"有效草稿"}],"stop_reason":"end_turn","stop_sequence":null,"usage":{"input_tokens":10,"output_tokens":4}}).to_string();
        write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",reply.len()).unwrap();
    });
    let model = archilore_agent::ModelConfig {
        provider: "anthropic".into(),
        model: "proxy-model-alias".into(),
        key: "sk-test-secret".into(),
        base: url.trim_end_matches("/v1").into(),
    };
    assert_eq!(
        model.complete("写作助手", "写一句").await.unwrap(),
        "有效草稿"
    );
    worker.join().unwrap();
}

#[tokio::test]
async fn stalled_requests_cancel_before_first_text_and_resume_the_same_message_repeatedly() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (root, lib, mut req) = fixture();
    for text in ["", "甲段。", "乙段。"] {
        let id = req.session_id.clone();
        let (url, worker) = server(1, move |_, _, socket| {
            let delta = if text.is_empty() {
                String::new()
            } else {
                chunk(json!({"content":text,"role":"assistant"}), Value::Null)
            };
            write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n{delta}").unwrap();
            socket.flush().unwrap();
            std::thread::sleep(Duration::from_millis(100));
            assert!(abort_turn(&id));
            std::thread::sleep(Duration::from_millis(700));
        });
        req.base_url = url;
        let start = Instant::now();
        let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
        assert!(
            start.elapsed() < Duration::from_millis(650),
            "cancel must wake the pending network read"
        );
        assert_eq!(result["status"], "paused");
        let message_id = result["assistantMessage"]["id"]
            .as_str()
            .unwrap()
            .to_string();
        if let Some(previous) = &req.resume_message_id {
            assert_eq!(previous, &message_id);
        }
        req.resume_message_id = Some(message_id);
        worker.join().unwrap();
    }
    let messages = lib.list_messages(&req.session_id).unwrap();
    assert_eq!(messages.len(), 2);
    assert_eq!(messages[1].content, "甲段。\n\n乙段。");
    drop(lib);
    let reopened = Library::open(&root.path().join("library.db"), root.path().into()).unwrap();
    assert_eq!(
        reopened.active_path(&req.session_id).unwrap()[1].content,
        "甲段。\n\n乙段。"
    );
}

#[tokio::test]
async fn provider_errors_preserve_status_and_redact_keys_and_context_retries_once() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    for code in [401, 429] {
        let (_dir, lib, mut req) = fixture();
        let (url, worker) = server(1, move |_, _, socket| {
            let body = json!({"error":{"message":"Synthetic failure sk-test-secret","code":"invalid_request"}}).to_string();
            write!(socket,"HTTP/1.1 {code} Error\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
        });
        req.base_url = url;
        let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
        worker.join().unwrap();
        assert_eq!(result["status"], "error");
        assert_eq!(
            result["assistantMessage"]["metadata"]["turn"]["status"],
            "error"
        );
        assert!(result["turn"]["error"]
            .as_str()
            .unwrap()
            .contains(&code.to_string()));
        assert!(!result.to_string().contains("sk-test-secret"));
    }
    let (_dir, lib, mut req) = fixture();
    let (url, worker) = server(2, |i, _, socket| {
        if i == 0 {
            let body = r#"{"error":{"message":"maximum context length exceeded","code":"context_length_exceeded"}}"#;
            write!(socket,"HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
        } else {
            complete(socket, "灯亮了。");
        }
    });
    req.base_url = url;
    let mut events = Vec::new();
    let result = run_turn(lib.clone(), req.clone(), |e| events.push(e))
        .await
        .unwrap();
    worker.join().unwrap();
    assert_eq!(result["status"], "completed");
    assert_eq!(result["turn"]["retriedAfterContextExceeded"], true);
    assert_eq!(events.iter().filter(|e| e["type"] == "reset").count(), 1);
    assert_eq!(lib.list_messages(&req.session_id).unwrap().len(), 2);
}

#[tokio::test]
async fn rig_executes_registered_tools_and_proposals_stay_pending_until_accepted() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, mut req) = fixture();
    let (url, worker) = server(2, |i, body, socket| {
        let names: Vec<_> = body["tools"]
            .as_array()
            .unwrap()
            .iter()
            .map(|t| t["function"]["name"].as_str().unwrap())
            .collect();
        for (name, _) in archilore_narrative::COWRITE_TOOLS {
            assert!(names.contains(name));
        }
        if i == 0 {
            let delta = json!({"role":"assistant","tool_calls":[{"index":0,"id":"call-1","type":"function","function":{"name":"propose_character","arguments":"{\"name\":\"林霜\",\"aliases\":[\"霜客\"],\"summary\":\"调查员\",\"visualAnchorPrompt\":\"investigator in a blue coat\"}"}}]});
            let text = format!(
                "{}{}data: [DONE]\n\n",
                chunk(delta, Value::Null),
                chunk(json!({}), json!("tool_calls"))
            );
            write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}",text.len()).unwrap();
        } else {
            assert!(body["messages"]
                .as_array()
                .unwrap()
                .iter()
                .any(|m| m["role"] == "tool"));
            complete(socket, "请确认人物提议。");
        }
    });
    req.base_url = url;
    let mut events = Vec::new();
    let result = run_turn(lib.clone(), req.clone(), |e| events.push(e))
        .await
        .unwrap();
    worker.join().unwrap();
    assert_eq!(result["status"], "completed", "{result}");
    assert!(lib.list_characters(&req.project_id).unwrap().is_empty());
    assert!(events
        .iter()
        .any(|e| e["type"] == "proposal" && e["kind"] == "character"));
    let proposal = &result["turn"]["proposals"][0];
    let first = lib
        .accept_character_proposal(&req.project_id, proposal)
        .unwrap();
    let again = lib
        .accept_character_proposal(&req.project_id, &json!({"name":"霜客"}))
        .unwrap();
    assert_eq!(first["id"], again["id"]);
}

#[tokio::test]
async fn interrupted_stream_keeps_partial_draft_as_error_and_retry_is_bounded() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, mut req) = fixture();
    let (url, worker) = server(1, |_, _, socket| {
        let body = chunk(
            json!({"role":"assistant","content":"半段草稿"}),
            Value::Null,
        );
        write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: 100000\r\nConnection: close\r\n\r\n{body}").unwrap();
    });
    req.base_url = url;
    let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    assert_eq!(result["status"], "error");
    assert_eq!(result["fullOutput"], "半段草稿");
    assert!(!result["assistantMessage"]["metadata"]["isPaused"]
        .as_bool()
        .unwrap());
    let (url, worker) = server(2, |_, _, socket| {
        let body = r#"{"error":{"message":"context_length_exceeded"}}"#;
        write!(socket,"HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
    });
    req.base_url = url;
    req.resume_message_id = Some(result["assistantMessage"]["id"].as_str().unwrap().into());
    let failed = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    assert_eq!(failed["status"], "error");
    assert_eq!(failed["turn"]["retriedAfterContextExceeded"], true);
    assert_eq!(failed["fullOutput"], "半段草稿");
}

#[tokio::test]
async fn closing_waits_for_draft_persistence_and_refuses_failed_write() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (dir, lib, mut req) = fixture();
    let db = rusqlite::Connection::open(dir.path().join("library.db")).unwrap();
    db.execute_batch("CREATE TRIGGER reject_draft BEFORE INSERT ON chat_messages WHEN NEW.role = 'assistant' BEGIN SELECT RAISE(FAIL, 'injected disk failure'); END;").unwrap();
    let (url, worker) = server(1, |_, _, socket| {
        let body = chunk(
            json!({"role":"assistant","content":"需要保留的草稿"}),
            Value::Null,
        );
        write!(
            socket,
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n{body}"
        )
        .unwrap();
        socket.flush().unwrap();
        std::thread::sleep(Duration::from_millis(500));
    });
    req.base_url = url;
    let (signal, mut observed) = tokio::sync::watch::channel(false);
    let run = run_turn(lib.clone(), req.clone(), move |event| {
        if event["type"] == "text" {
            signal.send_replace(true);
        }
    });
    let close = async {
        observed.changed().await.unwrap();
        archilore_agent::pause_all_turns().await
    };
    let (run, closed) = tokio::join!(run, close);
    assert!(run.is_err());
    assert!(closed.is_err());
    assert!(archilore_agent::pause_all_turns().await.is_err());
    db.execute_batch("DROP TRIGGER reject_draft").unwrap();
    archilore_agent::pause_all_turns().await.unwrap();
    assert_eq!(
        lib.active_path(&req.session_id)
            .unwrap()
            .last()
            .unwrap()
            .content,
        "需要保留的草稿"
    );
    worker.join().unwrap();
}

#[tokio::test]
async fn deleting_a_session_discards_its_failed_draft_and_allows_exit() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (dir, lib, mut req) = fixture();
    let db = rusqlite::Connection::open(dir.path().join("library.db")).unwrap();
    db.execute_batch("CREATE TRIGGER reject_draft BEFORE INSERT ON chat_messages WHEN NEW.role = 'assistant' BEGIN SELECT RAISE(FAIL, 'injected disk failure'); END;").unwrap();
    let (url, worker) = server(1, |_, _, socket| complete(socket, "将被明确删除的合成稿"));
    req.base_url = url;
    assert!(run_turn(lib.clone(), req.clone(), |_| {}).await.is_err());
    assert!(archilore_agent::pause_all_turns().await.is_err());
    lib.delete_session(&req.session_id).unwrap();
    archilore_agent::pause_all_turns().await.unwrap();
    worker.join().unwrap();
}

fn system_of(body: &Value) -> String {
    body["messages"]
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["role"] == "system")
        .map(|m| m["content"].to_string())
        .unwrap_or_default()
}

#[tokio::test]
async fn turns_send_real_history_and_keep_the_system_prefix_byte_identical() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, mut req) = fixture();
    let bodies = Arc::new(std::sync::Mutex::new(Vec::new()));
    let seen = bodies.clone();
    let (url, worker) = server(2, move |i, body, socket| {
        seen.lock().unwrap().push(body);
        complete(
            socket,
            if i == 0 {
                "第一轮草稿。"
            } else {
                "第二轮草稿。"
            },
        );
    });
    req.base_url = url;
    run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    req.prompt = "再写一段".into();
    run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    let bodies = bodies.lock().unwrap();
    assert_eq!(
        system_of(&bodies[0]),
        system_of(&bodies[1]),
        "cacheable prefix"
    );
    let roles: Vec<_> = bodies[1]["messages"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["role"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(roles, ["system", "user", "assistant", "user"]);
    let last = bodies[1]["messages"][3]["content"].to_string();
    assert!(last.contains("【作者的话】") && last.contains("再写一段"));
    assert_eq!(bodies[1]["messages"][2]["content"], "第一轮草稿。");
}

#[tokio::test]
async fn cliches_in_a_draft_are_listed_beside_the_reply() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, mut req) = fixture();
    let (url, worker) = server(1, |_, _, socket| {
        complete(socket, "老周终于抬起头，眼中闪过一丝复杂的情绪。");
    });
    req.base_url = url;
    req.mode = Some("draft".into());
    let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    let cliches = result["turn"]["cliches"].as_array().unwrap();
    assert_eq!(cliches.len(), 1, "{result}");
    assert_eq!(cliches[0]["text"], "眼中闪过一丝复杂");
    assert!(cliches[0]["suggestion"].as_str().unwrap().contains("瞳孔"));
}

#[tokio::test]
async fn anthropic_turns_ask_for_prompt_caching() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, mut req) = fixture();
    let (url, worker) = server(1, |_, body, socket| {
        assert!(body.to_string().contains("cache_control"), "{body}");
        let reply = json!({"type":"error","error":{"type":"invalid_request_error","message":"fixture stops here"}}).to_string();
        write!(socket,"HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",reply.len()).unwrap();
    });
    req.provider = "anthropic".into();
    req.base_url = url.trim_end_matches("/v1").into();
    let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    assert_eq!(result["status"], "error");
}

#[tokio::test]
async fn vendor_limits_are_learned_and_the_retry_fits_them() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (root, lib, mut req) = fixture();
    // Plenty of material so the first packet is larger than the real limit.
    for i in 0..60 {
        lib.create_character(json!({"projectId":req.project_id,"name":format!("人物{i}"),"summary":"很长的介绍。".repeat(30)}))
            .unwrap();
    }
    let user = lib
        .append_message(
            &req.session_id,
            None,
            "user",
            &"早先的讨论。".repeat(2500),
            &json!({}),
        )
        .unwrap();
    lib.append_message(
        &req.session_id,
        Some(&user.id),
        "assistant",
        &"很长的回复。".repeat(2500),
        &json!({}),
    )
    .unwrap();
    let sizes = Arc::new(std::sync::Mutex::new(Vec::new()));
    let seen = sizes.clone();
    let (url, worker) = server(2, move |i, body, socket| {
        let text: String = body["messages"]
            .as_array()
            .unwrap()
            .iter()
            .map(|m| m["content"].to_string())
            .collect();
        seen.lock()
            .unwrap()
            .push(archilore_agent::estimate_tokens(&text));
        if i == 0 {
            let body = r#"{"error":{"message":"This model's maximum context length is 6000 tokens. However, your messages resulted in 30000 tokens.","code":"context_length_exceeded"}}"#;
            write!(socket,"HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
        } else {
            complete(socket, "短一些的草稿。");
        }
    });
    req.base_url = url;
    let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    assert_eq!(result["status"], "completed", "{result}");
    let profile = archilore_secrets::get_model_profile(root.path(), "custom", "fixture").unwrap();
    assert_eq!(profile.context_window, Some(6000));
    let sizes = sizes.lock().unwrap();
    assert!(
        sizes[0] > 6000,
        "first packet assumed a bigger window: {sizes:?}"
    );
    assert!(sizes[1] < 6000, "retry fits the learned limit: {sizes:?}");
    assert!(result["turn"]["omissions"]
        .as_array()
        .unwrap()
        .iter()
        .any(|o| o.as_str().unwrap().contains("按它的上限")));
}

#[tokio::test]
async fn continuing_a_long_draft_sends_only_its_ending() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, mut req) = fixture();
    let draft = format!("开头一句。{}草稿最后一句。", "中间的长段落。".repeat(20000));
    let user = lib
        .append_message(&req.session_id, None, "user", "写这一章", &json!({}))
        .unwrap();
    let paused = lib
        .append_message(
            &req.session_id,
            Some(&user.id),
            "assistant",
            &draft,
            &json!({"isPaused":true,"turn":{"mode":"draft"}}),
        )
        .unwrap();
    let (url, worker) = server(1, |_, body, socket| {
        let text = body.to_string();
        assert!(text.contains("草稿最后一句。"));
        assert!(
            !text.contains("开头一句。"),
            "the whole draft is not resent"
        );
        assert!(text.contains("写这一章"), "the original request stays");
        complete(socket, "接着写的部分。");
    });
    req.base_url = url;
    req.resume_message_id = Some(paused.id.clone());
    req.prompt = String::new();
    let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    worker.join().unwrap();
    assert_eq!(result["status"], "completed", "{result}");
    assert!(result["fullOutput"]
        .as_str()
        .unwrap()
        .ends_with("接着写的部分。"));
}

fn json_reply(socket: &mut TcpStream, content: &str) {
    let reply = json!({"id":"x","object":"chat.completion","created":0,"model":"fixture","choices":[{"index":0,"message":{"role":"assistant","content":content},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":110}}).to_string();
    write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}",reply.len()).unwrap();
}

#[tokio::test]
async fn a_long_selection_is_rewritten_in_segments_that_carry_the_previous_ending() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (root, lib, mut req) = fixture();
    archilore_secrets::update_model_profile(root.path(), "custom", "fixture", |p| {
        p.context_window = Some(9000)
    })
    .unwrap();
    let paragraphs: Vec<String> = (0..12)
        .map(|i| format!("第{i}段原文。{}", "雨".repeat(150)))
        .collect();
    let selection = paragraphs.join("\n\n");
    let prompts = Arc::new(std::sync::Mutex::new(Vec::new()));
    let seen = prompts.clone();
    let (url, worker) = server(32, move |i, body, socket| {
        let prompt = body.to_string();
        seen.lock().unwrap().push(prompt);
        json_reply(socket, &format!("改写{i}。"));
    });
    req.base_url = url;
    req.mode = Some("rewrite".into());
    req.selection = Some(selection.clone());
    req.prompt = "改得更克制".into();
    let result = run_turn(lib.clone(), req.clone(), |_| {}).await.unwrap();
    let calls = prompts.lock().unwrap().len();
    drop(worker);
    assert_eq!(result["status"], "completed", "{result}");
    assert!(calls > 1, "rewritten in {calls} request(s)");
    let output = result["fullOutput"].as_str().unwrap();
    assert!(output.starts_with("改写0。") && output.contains("\n\n改写1。"));
    let prompts = prompts.lock().unwrap();
    assert!(prompts[1].contains("上一段改写后的结尾是：「改写0。」"));
    assert!(
        prompts.iter().all(|p| !p.contains(&selection)),
        "no request carries the whole selection"
    );
    assert!(result["turn"]["omissions"].to_string().contains("分成"));
    // “换一种写法”要从作者消息上读回同一份选段与模式
    let asked = lib
        .active_path(&req.session_id)
        .unwrap()
        .into_iter()
        .find(|m| m.role == "user")
        .unwrap()
        .metadata;
    assert_eq!(asked["request"]["mode"], "rewrite");
    assert_eq!(asked["request"]["selection"]["text"], selection.trim());
}

#[tokio::test]
async fn chapter_checks_read_long_chapters_in_segments_and_merge_findings() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (root, lib, req) = fixture();
    archilore_secrets::update_model_profile(root.path(), "custom", "fixture", |p| {
        p.context_window = Some(9000)
    })
    .unwrap();
    lib.create_axiom(
        json!({"projectId":req.project_id,"title":"灯不灭","content":"港城的灯夜里不能全灭"}),
    )
    .unwrap();
    let text = (0..60)
        .map(|i| format!("第{i}段，灯还亮着。{}", "风".repeat(150)))
        .collect::<Vec<_>>()
        .join("\n\n");
    let (url, worker) = server(32, |i, body, socket| {
        assert!(
            body.to_string().contains("灯不灭"),
            "rules are in every segment"
        );
        let finding = json!({"violations":[{"type":"axiom","severity":"warning","message":"灯全灭了","rule":"灯不灭","suggestion":"留一盏","quote":"灯全灭"}]});
        let content = if i < 2 {
            finding.to_string()
        } else {
            json!({"violations":[]}).to_string()
        };
        json_reply(socket, &content);
    });
    let model = archilore_agent::ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-test-secret".into(),
        base: url,
    };
    let result = archilore_agent::check_chapter(&lib, &req.project_id, None, &text, Ok(model))
        .await
        .unwrap();
    drop(worker);
    assert_eq!(result["usedFallback"], false, "{result}");
    assert!(result["segments"].as_u64().unwrap() > 1);
    assert_eq!(
        result["violations"].as_array().unwrap().len(),
        1,
        "the same finding is merged"
    );
    let offline =
        archilore_agent::check_chapter(&lib, &req.project_id, None, &text, Err("离线".into()))
            .await
            .unwrap();
    assert_eq!(offline["usedFallback"], true);
}

#[tokio::test]
async fn loosely_written_findings_are_kept_not_dropped() {
    let _guard = TURN_TEST_LOCK.lock().unwrap();
    let (_dir, lib, req) = fixture();
    // 小模型常写中文类型、漏掉建议；整条丢掉会让作者以为“没有冲突”
    let (url, worker) = server(1, |_, _, socket| {
        let content = json!({"violations":[
            {"type":"规则","severity":"high","message":"青灯会的人进了官府","rule":"青灯不入官府","quote":"走进了雾港官府"},
            {"type":"axiom","severity":"warning","message":"  "}
        ]})
        .to_string();
        json_reply(socket, &content);
    });
    let model = archilore_agent::ModelConfig {
        provider: "custom".into(),
        model: "fixture".into(),
        key: "sk-test-secret".into(),
        base: url,
    };
    let result = archilore_agent::check_chapter(
        &lib,
        &req.project_id,
        None,
        "昨夜，青灯会的三个人走进了雾港官府。",
        Ok(model),
    )
    .await
    .unwrap();
    worker.join().unwrap();
    let rows = result["violations"].as_array().unwrap();
    assert_eq!(rows.len(), 1, "{result}");
    assert_eq!(rows[0]["type"], "axiom");
    assert_eq!(rows[0]["severity"], "error");
    assert_eq!(rows[0]["suggestion"], "");
    assert_eq!(rows[0]["quote"], "走进了雾港官府");
}

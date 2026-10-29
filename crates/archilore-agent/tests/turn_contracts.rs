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
    let (url, worker) = server(2, |_, body, socket| {
        let prompt = body["messages"].to_string();
        assert!(prompt.contains("最后确认：信已归还，旅人仍然活着。"));
        assert!(prompt.contains("中间内容因预算省略"));
        let reply=json!({"id":"summary","object":"chat.completion","created":0,"model":"fixture","choices":[{"index":0,"message":{"role":"assistant","content":"{\"summary\":\"信已归还，旅人活着\",\"keyEvents\":[\"还信\"]}"},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":110}}).to_string();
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
    archilore_agent::metabolize_chapter(&lib, &req.project_id, &n.id, Ok(model))
        .await
        .unwrap();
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
        .accept_character_proposal(&req.project_id, None, proposal)
        .unwrap();
    let again = lib
        .accept_character_proposal(&req.project_id, None, &json!({"name":"霜客"}))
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

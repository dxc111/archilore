use archilore_models::{
    default_base_url, fetch_remote_models, parse_model_json, redact_error, test_connection,
    TestConnectionParams,
};
use serde_json::{json, Value};
use std::{
    io::{Read, Write},
    net::TcpListener,
};

#[tokio::test]
async fn catalogs_filter_noise_and_connection_tests_use_the_selected_model() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}/v1", listener.local_addr().unwrap());
    let thread = std::thread::spawn(move || {
        for index in 0..2 {
            let (mut socket, _) = listener.accept().unwrap();
            socket
                .set_read_timeout(Some(std::time::Duration::from_secs(5)))
                .unwrap();
            let mut bytes = Vec::new();
            let mut buffer = [0; 4096];
            loop {
                let n = socket.read(&mut buffer).unwrap();
                assert!(n > 0);
                bytes.extend_from_slice(&buffer[..n]);
                if let Some(pos) = bytes.windows(4).position(|v| v == b"\r\n\r\n") {
                    let headers = String::from_utf8_lossy(&bytes[..pos]);
                    let length = headers
                        .lines()
                        .find_map(|l| {
                            l.to_lowercase()
                                .strip_prefix("content-length:")
                                .map(|v| v.trim().parse::<usize>().unwrap())
                        })
                        .unwrap_or(0);
                    if bytes.len() >= pos + 4 + length {
                        if index == 0 {
                            assert!(headers.starts_with("GET /v1/models "));
                        } else {
                            let body: Value =
                                serde_json::from_slice(&bytes[pos + 4..pos + 4 + length]).unwrap();
                            assert_eq!(body["model"], "chosen-model");
                        }
                        break;
                    }
                }
            }
            let body=if index==0 {json!({"object":"list","data":[{"id":"chosen-model","object":"model","created":0,"owned_by":"fixture"},{"id":"text-embedding-fixture","object":"model","created":0,"owned_by":"fixture"} ]})} else {json!({"id":"fixture","object":"chat.completion","created":0,"model":"chosen-model","choices":[{"index":0,"message":{"role":"assistant","content":"OK"},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":1,"total_tokens":6}})}.to_string();
            write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
        }
    });
    let models = fetch_remote_models("custom", Some("sk-test-secret"), Some(&base))
        .await
        .unwrap();
    assert_eq!(models.len(), 1);
    assert_eq!(models[0].id, "chosen-model");
    assert_eq!(models[0].provider, "custom");
    let result = test_connection(TestConnectionParams {
        provider: "custom".into(),
        api_key: Some("sk-test-secret".into()),
        base_url: Some(base),
        model_id: Some("chosen-model".into()),
    })
    .await
    .unwrap();
    assert!(result.success, "{}", result.message);
    thread.join().unwrap();
}

#[test]
fn provider_defaults_model_json_and_errors_are_validated() {
    assert_eq!(
        default_base_url("zai-coding-cn"),
        "https://open.bigmodel.cn/api/coding/paas/v4"
    );
    assert_eq!(default_base_url("ollama"), "http://localhost:11434");
    assert_eq!(
        parse_model_json("```json\n{\"title\":\"雾港\"}\n```").unwrap()["title"],
        "雾港"
    );
    assert!(parse_model_json("不是 JSON").is_err());
    let error = redact_error(
        "HTTP 401 key=secret Bearer sk-test-secret ?key=secret",
        "secret",
    );
    assert!(error.contains("401"));
    assert!(!error.contains("secret"));
}

#[tokio::test]
async fn openai_uses_responses_without_storing_content_and_keeps_selected_model() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}/v1", listener.local_addr().unwrap());
    let worker = std::thread::spawn(move || {
        let (mut socket, _) = listener.accept().unwrap();
        socket
            .set_read_timeout(Some(std::time::Duration::from_secs(5)))
            .unwrap();
        let mut bytes = Vec::new();
        let mut buf = [0; 4096];
        loop {
            let count = socket.read(&mut buf).unwrap();
            assert!(count > 0);
            bytes.extend_from_slice(&buf[..count]);
            if let Some(pos) = bytes.windows(4).position(|b| b == b"\r\n\r\n") {
                let headers = String::from_utf8_lossy(&bytes[..pos]);
                let length = headers
                    .lines()
                    .find_map(|line| {
                        line.to_lowercase()
                            .strip_prefix("content-length:")
                            .map(|s| s.trim().parse::<usize>().unwrap())
                    })
                    .unwrap();
                if bytes.len() < pos + 4 + length {
                    continue;
                }
                assert!(headers.starts_with("POST /v1/responses "));
                let body: Value =
                    serde_json::from_slice(&bytes[pos + 4..pos + 4 + length]).unwrap();
                assert_eq!(body["model"], "chosen-model");
                assert_eq!(body["store"], false);
                break;
            }
        }
        let body = json!({"id":"resp_fixture","object":"response","created_at":0,"status":"completed","model":"chosen-model",
            "output":[{"type":"message","id":"msg_fixture","role":"assistant","status":"completed","content":[{"type":"output_text","text":"OK","annotations":[]}]}]}).to_string();
        write!(socket,"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",body.len()).unwrap();
    });
    let result = test_connection(TestConnectionParams {
        provider: "openai".into(),
        api_key: Some("sk-test-only".into()),
        base_url: Some(base),
        model_id: Some("chosen-model".into()),
    })
    .await
    .unwrap();
    assert!(result.success, "{}", result.message);
    worker.join().unwrap();
}

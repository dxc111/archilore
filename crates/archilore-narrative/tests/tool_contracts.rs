use archilore_library::Library;
use archilore_narrative::{cowrite_tools, lint_de_ai};
use serde_json::{from_value, json};
use std::sync::Arc;

#[tokio::test]
async fn all_narrative_tools_run_their_real_handlers() {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    let tools = cowrite_tools(lib.clone(), &project.id, None);
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    let node = call("create_outline_node")
        .run(json!({"title":"开篇"}))
        .await
        .unwrap()
        .as_json()
        .unwrap()
        .clone();
    assert!(call("update_outline_node")
        .run(json!({"nodeId":node["id"],"title":"新题","parentId":null}))
        .await
        .is_ok());
    let deleted = call("delete_outline_node")
        .run(json!({"nodeId":node["id"]}))
        .await
        .unwrap();
    assert_eq!(deleted.as_json().unwrap()["pending"], true);
    assert_eq!(lib.load_outline(&project.id).unwrap().roots.len(), 1);
    assert!(call("batch_create_chapters")
        .run(json!({"chapters":[{"title":"第二章"},{"title":"第三章"}]}))
        .await
        .is_ok());
    assert!(call("batch_create_chapters")
        .run(json!({"chapters":[{"title":"正常"},{"title":4}]}))
        .await
        .is_err());
    assert_eq!(
        call("get_outline")
            .run(json!({}))
            .await
            .unwrap()
            .as_json()
            .unwrap()["roots"]
            .as_array()
            .unwrap()
            .len(),
        3
    );
    assert!(
        call("audit_lore")
            .run(json!({"text":"港口风起。"}))
            .await
            .unwrap()
            .as_json()
            .unwrap()["usedFallback"]
            == true
    );
    assert!(call("propose_character")
        .run(json!({"name":"顾舟","summary":"旅人","visualAnchorPrompt":"traveler"}))
        .await
        .is_ok());
    assert!(call("propose_character")
        .run(json!({"name":"顾舟","aliases":"非法数组"}))
        .await
        .is_err());
    assert!(call("propose_location")
        .run(json!({"name":"雾港","summary":"港城","visualAnchorPrompt":"foggy port"}))
        .await
        .is_ok());
    let pending = call("record_foreshadowing")
        .run(json!({"nodeId":node["id"],"action":"plant","description":"铜钥匙"}))
        .await
        .unwrap();
    assert_eq!(pending.as_json().unwrap()["pending"], true);
    assert!(lib.list_characters(&project.id).unwrap().is_empty());
    assert!(lib.list_locations(&project.id).unwrap().is_empty());
    assert!(lib.list_foreshadowing(&project.id).unwrap().is_empty());
}

#[test]
fn lint_positions_use_utf16_for_chinese_and_emoji() {
    let text = "甲😀乙，值得一提的是，灯亮了。";
    let lint = lint_de_ai(text);
    let issue = &lint["issues"][0];
    let units: Vec<_> = text.encode_utf16().collect();
    let index = issue["index"].as_u64().unwrap() as usize;
    let len = issue["length"].as_u64().unwrap() as usize;
    assert_eq!(index, 5);
    assert_eq!(
        String::from_utf16(&units[index..index + len]).unwrap(),
        issue["matchedText"].as_str().unwrap()
    );
    assert!(lint_de_ai("")["issues"].as_array().unwrap().is_empty());
}

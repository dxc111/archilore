use archilore_library::Library;
use archilore_narrative::{cowrite_tools, lint_de_ai, ToolOptions};
use serde_json::{from_value, json};
use std::sync::Arc;

#[tokio::test]
async fn all_narrative_tools_run_their_real_handlers() {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    let tools = cowrite_tools(lib.clone(), &project.id, None, ToolOptions::default());
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    let node = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"title":"开篇","level":"chapter"})).unwrap(),
        )
        .unwrap();
    let node = serde_json::to_value(&node).unwrap();
    let change = call("propose_outline_change")
        .run(json!({"op":"update","nodeId":node["id"],"node":{"title":"新题"}}))
        .await
        .unwrap();
    assert_eq!(change.as_json().unwrap()["pending"], true);
    assert_eq!(
        lib.require_node(&project.id, node["id"].as_str().unwrap())
            .unwrap()
            .title,
        "开篇",
        "nothing changes before the author accepts"
    );
    let batch = call("propose_outline_change")
        .run(json!({"op":"batch","chapters":[{"title":"第二章"},{"title":"第三章"}]}))
        .await
        .unwrap();
    assert!(call("propose_outline_change")
        .run(json!({"op":"batch","chapters":[{"title":"正常"},{"synopsis":"缺标题"}]}))
        .await
        .is_err());
    assert_eq!(lib.load_outline(&project.id).unwrap().roots.len(), 1);
    lib.accept_proposal(
        batch.as_json().unwrap()["proposalId"].as_str().unwrap(),
        None,
    )
    .unwrap();
    lib.accept_proposal(
        change.as_json().unwrap()["proposalId"].as_str().unwrap(),
        None,
    )
    .unwrap();
    assert_eq!(
        lib.require_node(&project.id, node["id"].as_str().unwrap())
            .unwrap()
            .title,
        "新题"
    );
    let deleted = call("delete_outline_node")
        .run(json!({"nodeId":node["id"]}))
        .await
        .unwrap();
    assert_eq!(deleted.as_json().unwrap()["pending"], true);
    assert_eq!(lib.load_outline(&project.id).unwrap().roots.len(), 3);
    assert_eq!(
        call("get_outline")
            .run(json!({}))
            .await
            .unwrap()
            .as_json()
            .unwrap()["chapters"]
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
    let pending = call("propose_thread")
        .run(json!({"nodeId":node["id"],"action":"plant","description":"铜钥匙"}))
        .await
        .unwrap();
    assert_eq!(pending.as_json().unwrap()["pending"], true);
    assert!(lib.list_characters(&project.id).unwrap().is_empty());
    assert!(lib.list_locations(&project.id).unwrap().is_empty());
    assert!(lib.list_foreshadowing(&project.id).unwrap().is_empty());
}

#[tokio::test]
async fn read_tools_return_whole_entries_and_stop_when_the_budget_is_spent() {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    lib.create_character(
        json!({"projectId":project.id,"name":"林霜","aliases":["霜儿"],"summary":"调查员"}),
    )
    .unwrap();
    let chapter = lib
        .create_outline_node(from_value(json!({"projectId":project.id,"title":"第一章"})).unwrap())
        .unwrap();
    lib.save_blocks(
        &project.id,
        &chapter.id,
        from_value(json!([{"id":"b","content":format!("<p>{}</p>", "雨。".repeat(2000))}]))
            .unwrap(),
    )
    .unwrap();
    let tools = cowrite_tools(
        lib.clone(),
        &project.id,
        None,
        ToolOptions {
            read_budget_chars: 3_500,
            chapter_page_chars: 3_000,
            ..ToolOptions::default()
        },
    );
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    let found = call("get_lore").run(json!({"name":"霜儿"})).await.unwrap();
    let found = found.as_json().unwrap();
    assert_eq!(found["entry"]["name"], "林霜");
    assert!(found["entry"].get("createdAt").is_none());
    let page = call("read_chapter")
        .run(json!({"nodeId":chapter.id}))
        .await
        .unwrap();
    let page = page.as_json().unwrap();
    assert_eq!(page["text"].as_str().unwrap().chars().count(), 3000);
    assert_eq!(page["more"], true);
    let spent = call("read_chapter")
        .run(json!({"nodeId":chapter.id,"start":3000}))
        .await
        .unwrap();
    assert!(spent.as_json().unwrap()["notice"].is_string());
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

#[tokio::test]
async fn memory_tools_search_states_and_propose_without_writing() {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    let person = lib
        .create_character(json!({"projectId":project.id,"name":"林霜","summary":"调查员"}))
        .unwrap();
    let first = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"title":"第一章","level":"chapter"})).unwrap(),
        )
        .unwrap();
    let second = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"title":"第二章","level":"chapter"})).unwrap(),
        )
        .unwrap();
    lib.save_blocks(
        &project.id,
        &first.id,
        from_value(
            json!([{"id":"a","content":"<p>林霜在码头捡到一枚铜钥匙。</p><p>雨停了。</p>"}]),
        )
        .unwrap(),
    )
    .unwrap();
    lib.save_blocks(
        &project.id,
        &second.id,
        from_value(json!([{"id":"b","content":"<p>林霜把铜钥匙交给了沈默。</p>"}])).unwrap(),
    )
    .unwrap();
    lib.add_state(&project.id, &json!({"subjectKind":"character","subjectId":person["id"],"nodeId":first.id,"aspect":"持有","value":"铜钥匙"}))
        .unwrap();
    lib.add_state(&project.id, &json!({"subjectKind":"character","subjectId":person["id"],"nodeId":second.id,"aspect":"持有","value":"无"}))
        .unwrap();
    let tools = cowrite_tools(
        lib.clone(),
        &project.id,
        None,
        ToolOptions {
            current_node: Some(second.id.clone()),
            ..ToolOptions::default()
        },
    );
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    let found = call("search_manuscript")
        .run(json!({"query":"铜钥匙"}))
        .await
        .unwrap();
    let found = found.as_json().unwrap();
    assert_eq!(
        found["found"], 1,
        "only chapters before the current one: {found}"
    );
    assert_eq!(found["passages"][0]["chapter"], "第一章");
    let state = call("get_state")
        .run(json!({"subject":"林霜","asOfNodeId":first.id}))
        .await
        .unwrap();
    assert_eq!(state.as_json().unwrap()["state"]["持有"], "铜钥匙");
    let lore = call("search_lore")
        .run(json!({"query":"调查"}))
        .await
        .unwrap();
    assert_eq!(lore.as_json().unwrap()["results"][0]["name"], "林霜");
    let entry = call("propose_entry")
        .run(json!({"kind":"item","name":"铜钥匙","summary":"能打开旧港仓库的钥匙"}))
        .await
        .unwrap();
    assert_eq!(entry.as_json().unwrap()["pending"], true);
    let change = call("propose_state_change")
        .run(json!({"subject":"林霜","aspect":"所在","value":"旧港"}))
        .await
        .unwrap();
    assert_eq!(
        change.as_json().unwrap()["payload"]["nodeId"],
        second.id.as_str()
    );
    assert!(lib.list_entries(&project.id).unwrap().is_empty());
    assert_eq!(
        lib.list_proposals(&project.id, Some("pending"))
            .unwrap()
            .len(),
        2
    );
}

#[tokio::test]
async fn a_mode_policy_refuses_tools_it_does_not_allow() {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    let tools = cowrite_tools(
        lib.clone(),
        &project.id,
        None,
        ToolOptions {
            allowed: Some(vec!["get_outline".into()]),
            ..ToolOptions::default()
        },
    );
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    assert!(call("get_outline").run(json!({})).await.is_ok());
    assert!(call("propose_character")
        .run(json!({"name":"顾舟","summary":"旅人","visualAnchorPrompt":"traveler"}))
        .await
        .is_err());
    assert!(lib.list_proposals(&project.id, None).unwrap().is_empty());
}

#[tokio::test]
async fn new_chapters_default_to_the_volume_being_written() {
    // 真机：作者说“给第一卷再规划两章”，模型没填 parentId，采纳后章节落在最外层
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(from_value(json!({"name":"雾港"})).unwrap())
        .unwrap();
    let volume = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"title":"第一卷","level":"volume"})).unwrap(),
        )
        .unwrap();
    let chapter = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"parentId":volume.id,"title":"第一章","level":"chapter"}))
                .unwrap(),
        )
        .unwrap();
    let tools = cowrite_tools(
        lib.clone(),
        &project.id,
        None,
        ToolOptions {
            current_node: Some(chapter.id.clone()),
            ..ToolOptions::default()
        },
    );
    let call = |name: &str| tools.iter().find(|t| t.name().as_str() == name).unwrap();
    let batch = call("propose_outline_change")
        .run(json!({"op":"batch","chapters":[{"title":"第二章"},{"title":"第三章"}]}))
        .await
        .unwrap();
    let payload = &batch.as_json().unwrap()["payload"];
    assert_eq!(payload["parentId"], volume.id.as_str());
    assert_eq!(payload["parentTitle"], "第一卷");
    lib.accept_proposal(
        batch.as_json().unwrap()["proposalId"].as_str().unwrap(),
        None,
    )
    .unwrap();
    let outline = lib.load_outline(&project.id).unwrap();
    assert_eq!(outline.roots.len(), 1, "nothing lands outside the volume");
    assert_eq!(outline.roots[0].children.len(), 3);
}

#[test]
fn cliches_match_with_or_without_le() {
    // 真机草稿：去套话已发给模型，仍写了“眼中闪过一丝复杂的情绪”，而原规则只认“了一丝”
    for text in [
        "老周终于抬起头，眼中闪过一丝复杂的情绪。",
        "他眼底闪过了一抹冷冽的杀机。",
        "她嘴角勾起一抹玩味的弧度。",
    ] {
        let found = lint_de_ai(text);
        assert_eq!(found["totalIssues"], 1, "{text}: {found}");
    }
    assert_eq!(lint_de_ai("他抬眼看了看门口，又低下头。")["totalIssues"], 0);
}

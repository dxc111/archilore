use archilore_library::{ChatSessionInput, Library, OutlineNodeInput, ProjectInput};
use tempfile::tempdir;

#[test]
fn create_short_story_outline_and_blocks() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("data").join("archilore.db");
    let lib = Library::open(&db, dir.path().to_path_buf()).unwrap();

    // A fresh library has no series; books stand alone until the author groups them.
    assert!(lib.list_series().unwrap().is_empty());

    let project = lib
        .create_project(ProjectInput {
            name: Some("未命名短篇故事".into()),
            template: Some("short-story".into()),
            description: Some("全新的创作世界".into()),
            ..Default::default()
        })
        .unwrap();

    let chap = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(project.id.clone()),
            title: Some("正文 · 开篇".into()),
            level: Some("chapter".into()),
            ..Default::default()
        })
        .unwrap();

    let tree = lib.load_outline(&project.id).unwrap();
    assert_eq!(tree.roots.len(), 1);
    assert_eq!(tree.roots[0].title, "正文 · 开篇");

    let blocks = vec![archilore_blocks::ContentBlock {
        id: "b1".into(),
        node_id: chap.id.clone(),
        block_type: "paragraph".into(),
        content: serde_json::json!("雾港的灯亮了。"),
        order: 0,
        word_count: 0,
        hash: String::new(),
        mentioned_character_ids: vec![],
        created_at: String::new(),
        updated_at: String::new(),
    }];
    let saved = lib.save_blocks(&project.id, &chap.id, blocks).unwrap();
    assert!(saved.success);
    assert!(saved.total_word_count > 0);

    let loaded = lib.load_blocks(&project.id, &chap.id).unwrap();
    assert_eq!(loaded.len(), 1);

    let opened = lib.open_project(&project.id).unwrap().unwrap();
    assert_eq!(opened.project.name, "未命名短篇故事");
}

#[test]
fn chat_dag_keeps_the_selected_branch_and_folds_old_tool_results() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("data").join("archilore.db");
    let lib = Library::open(&db, dir.path().to_path_buf()).unwrap();
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港".into()),
            template: Some("short-story".into()),
            ..Default::default()
        })
        .unwrap();
    let session = lib
        .create_session(ChatSessionInput {
            project_id: Some(project.id.clone()),
            title: Some("开篇".into()),
            ..Default::default()
        })
        .unwrap();

    let user = lib
        .append_message(&session.id, None, "user", "写开篇", &serde_json::json!({}))
        .unwrap();
    let tool = lib
        .append_message(
            &session.id,
            Some(&user.id),
            "tool",
            "很长的工具原文，不该留在后续上下文里。",
            &serde_json::json!({ "kind": "tool_result" }),
        )
        .unwrap();
    let assistant = lib
        .append_message(
            &session.id,
            Some(&tool.id),
            "assistant",
            "雾港的灯亮了。",
            &serde_json::json!({}),
        )
        .unwrap();
    let branch_a = lib
        .append_message(
            &session.id,
            Some(&assistant.id),
            "user",
            "往码头走",
            &serde_json::json!({}),
        )
        .unwrap();
    let branch_b = lib
        .append_message(
            &session.id,
            Some(&assistant.id),
            "user",
            "回船舱",
            &serde_json::json!({}),
        )
        .unwrap();

    assert_eq!(
        lib.active_path(&session.id)
            .unwrap()
            .last()
            .map(|m| m.id.as_str()),
        Some(branch_b.id.as_str())
    );
    assert!(lib.switch_branch(&session.id, &branch_a.id).unwrap());
    let path = lib.active_path(&session.id).unwrap();
    assert_eq!(
        path.iter().map(|m| m.content.as_str()).collect::<Vec<_>>(),
        vec![
            "写开篇",
            "很长的工具原文，不该留在后续上下文里。",
            "雾港的灯亮了。",
            "往码头走"
        ]
    );
    assert!(!path.iter().any(|m| m.id == branch_b.id));

    let pruned = lib.prune_tool_results(&session.id, 1).unwrap();
    assert_eq!(pruned, 1);
    let folded = lib
        .list_messages(&session.id)
        .unwrap()
        .into_iter()
        .find(|m| m.id == tool.id)
        .unwrap();
    assert_eq!(folded.is_pruned, 1);
    assert!(folded.content.starts_with("[工具结果已折叠:"));
}

#[test]
fn outline_trash_restore_and_destroy_keep_the_tree() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("data").join("archilore.db");
    let lib = Library::open(&db, dir.path().to_path_buf()).unwrap();
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港".into()),
            template: Some("novel".into()),
            ..Default::default()
        })
        .unwrap();
    let volume = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(project.id.clone()),
            title: Some("第一卷".into()),
            level: Some("volume".into()),
            ..Default::default()
        })
        .unwrap();
    let chapter = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(project.id.clone()),
            parent_id: Some(Some(volume.id.clone())),
            title: Some("第一章".into()),
            level: Some("chapter".into()),
            ..Default::default()
        })
        .unwrap();

    let lifted = lib
        .update_outline_node(OutlineNodeInput {
            id: Some(chapter.id.clone()),
            parent_id: Some(None),
            ..Default::default()
        })
        .unwrap();
    assert!(lifted.parent_id.is_none());
    lib.update_outline_node(OutlineNodeInput {
        id: Some(chapter.id.clone()),
        parent_id: Some(Some(volume.id.clone())),
        ..Default::default()
    })
    .unwrap();

    lib.trash_outline_node(&volume.id).unwrap();
    assert!(lib.load_outline(&project.id).unwrap().roots.is_empty());
    let trashed = lib.list_trashed_outline(Some(&project.id)).unwrap();
    assert_eq!(trashed.len(), 2);
    let chapter_row = trashed
        .iter()
        .find(|item| item.node.id == chapter.id)
        .unwrap();
    assert_eq!(chapter_row.project_name, "雾港");
    assert_eq!(chapter_row.parent_title.as_deref(), Some("第一卷"));

    let restored = lib.restore_outline_node(&volume.id).unwrap();
    assert!(restored.success);
    assert_eq!(restored.restored_count, 2);
    assert_eq!(lib.load_outline(&project.id).unwrap().roots.len(), 1);

    lib.trash_outline_node(&volume.id).unwrap();
    let destroyed = lib.destroy_outline_node(&volume.id).unwrap();
    assert_eq!(destroyed.destroyed_count, 2);
    assert!(lib
        .list_trashed_outline(Some(&project.id))
        .unwrap()
        .is_empty());

    let leftover = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(project.id.clone()),
            title: Some("番外".into()),
            ..Default::default()
        })
        .unwrap();
    lib.trash_outline_node(&leftover.id).unwrap();
    let cleared = lib.clear_outline_trash(Some(&project.id)).unwrap();
    assert_eq!(cleared.count, 1);
    assert!(lib
        .list_trashed_outline(Some(&project.id))
        .unwrap()
        .is_empty());
}

#[test]
fn character_accept_and_txt_import_roundtrip() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("data").join("archilore.db");
    let lib = Library::open(&db, dir.path().to_path_buf()).unwrap();
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港".into()),
            ..Default::default()
        })
        .unwrap();

    let created = lib
        .accept_character_proposal(
            &project.id,
            &serde_json::json!({
                "name": "林霜",
                "summary": "港城调查员",
                "persisted": false
            }),
        )
        .unwrap();
    assert_eq!(created["name"], "林霜");
    assert!(created.get("persisted").is_none());
    assert_eq!(lib.list_characters(&project.id).unwrap().len(), 1);

    let source = dir.path().join("book.txt");
    std::fs::write(
        &source,
        "第一卷 启程\n第一章 初见\n林霜说道，雾港的灯亮了。\n第二章 秘密\n没人知道码头下的真相。\n",
    )
    .unwrap();
    let analysis = archilore_library::analyze_txt_file(source.to_str().unwrap()).unwrap();
    assert!(analysis["totalChapters"].as_i64().unwrap() >= 2);
    let imported = lib
        .import_txt(&serde_json::json!({
            "projectName": analysis["suggestedTitle"],
            "volumes": analysis["volumes"],
            "characters": [{ "name": "林霜", "summary": "从书稿中确认" }]
        }))
        .unwrap();
    let tree = lib.load_outline(&imported.id).unwrap();
    assert_eq!(tree.roots.len(), 1);
    assert!(!tree.roots[0].children.is_empty());
    assert_eq!(lib.list_characters(&imported.id).unwrap().len(), 1);

    let node = &tree.roots[0].children[0];
    let removed = lib.accept_outline_deletion(&imported.id, &node.id).unwrap();
    assert_eq!(removed["deleted"], true);
}

#[test]
fn vault_sync_writes_chapter_markdown_without_inventing_people() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("archilore.db");
    let lib = Library::open(&db, dir.path().to_path_buf()).unwrap();
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港".into()),
            template: Some("short-story".into()),
            ..Default::default()
        })
        .unwrap();
    let chap = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(project.id.clone()),
            title: Some("开篇".into()),
            level: Some("chapter".into()),
            ..Default::default()
        })
        .unwrap();
    lib.save_blocks(
        &project.id,
        &chap.id,
        vec![archilore_blocks::ContentBlock {
            id: "b1".into(),
            node_id: chap.id.clone(),
            block_type: "paragraph".into(),
            content: serde_json::json!("<p>灯亮了。</p>"),
            order: 0,
            word_count: 0,
            hash: String::new(),
            mentioned_character_ids: vec![],
            created_at: String::new(),
            updated_at: String::new(),
        }],
    )
    .unwrap();
    let custom = dir.path().join("mirror");
    lib.set_vault_path(custom.to_str().unwrap()).unwrap();
    let synced = lib.sync_vault().unwrap();
    assert_eq!(synced["success"], true);
    assert!(synced["filesCount"].as_u64().unwrap() >= 4);
    let chapter =
        std::fs::read_to_string(custom.join("雾港").join("Chapters").join("开篇.md")).unwrap();
    assert!(chapter.contains("灯亮了"));
    let people = std::fs::read_to_string(custom.join("雾港").join("characters.json")).unwrap();
    assert_eq!(people.trim(), "[]");
}

#[test]
fn standalone_books_share_nothing_and_leaving_a_series_keeps_its_style() {
    use archilore_library::SeriesInput;
    use serde_json::json;
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().to_path_buf()).unwrap();
    let book = |name: &str| {
        lib.create_project(ProjectInput { name: Some(name.into()), ..Default::default() })
            .unwrap()
    };
    let a = book("甲");
    let b = book("乙");
    let solo = book("丙");
    lib.create_character(json!({"projectId":solo.id,"name":"孤影"})).unwrap();
    assert!(lib.list_characters(&a.id).unwrap().is_empty());

    let series = lib
        .create_series(
            SeriesInput {
                name: Some("系列".into()),
                settings: Some(json!({"writingStyle":{"tone":"潮湿","pov":"first_person"}})),
                ..Default::default()
            },
            &[a.id.clone(), b.id.clone()],
        )
        .unwrap();
    lib.save_project(ProjectInput {
        id: Some(a.id.clone()),
        settings: Some(json!({"writingStyle":{"pov":"third_omniscient","tone":"旧"}})),
        ..Default::default()
    })
    .unwrap();
    lib.create_character(json!({"projectId":a.id,"name":"林霜","scope":"series"})).unwrap();
    assert_eq!(lib.list_characters(&b.id).unwrap().len(), 1);
    assert!(lib.list_characters(&solo.id).unwrap().iter().all(|c| c["name"] != "林霜"));

    let moved = lib.set_project_series(&a.id, None).unwrap();
    assert_eq!(moved.series_id, None);
    assert_eq!(moved.settings["writingStyle"]["tone"], "潮湿");
    assert_eq!(moved.settings["writingStyle"]["pov"], "third_omniscient");
    assert!(lib.list_characters(&b.id).unwrap().is_empty());
    assert_eq!(lib.list_characters(&a.id).unwrap()[0]["scope"], "project");

    lib.delete_series(&series.id).unwrap();
    assert!(lib.list_series().unwrap().is_empty());
    let b = lib.list_projects().unwrap().into_iter().find(|p| p.id == b.id).unwrap();
    assert_eq!(b.series_id, None);
    assert_eq!(b.settings["writingStyle"]["tone"], "潮湿");
}

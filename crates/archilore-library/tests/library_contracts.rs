use archilore_library::{analyze_txt_file, export_manuscript, Library};
use serde_json::{from_value, json};
use std::io::Read;
use tempfile::tempdir;

#[test]
fn saved_prose_records_pending_names_but_never_creates_characters() {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"测试稿"})).unwrap())
        .unwrap();
    let n = lib
        .create_outline_node(from_value(json!({"projectId":p.id,"level":"chapter"})).unwrap())
        .unwrap();
    let blocks = from_value(
        json!([{"id":"b","content":"<p>林霜说道，门开了。</p><p>顾舟问道，钥匙呢？</p>"}]),
    )
    .unwrap();
    lib.save_blocks(&p.id, &n.id, blocks).unwrap();
    assert_eq!(lib.list_mentions(&p.id).unwrap().len(), 2);
    assert!(lib.list_characters(&p.id).unwrap().is_empty());
    lib.trash_outline_node(&n.id).unwrap();
    lib.save_blocks(
        &p.id,
        &n.id,
        from_value(json!([{"id":"b","content":"林霜说道，最后一句。"}])).unwrap(),
    )
    .unwrap();
}

#[test]
fn pruning_keeps_two_recent_turns_and_respects_the_active_branch() {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"测试稿"})).unwrap())
        .unwrap();
    let s = lib
        .create_session(from_value(json!({"projectId":p.id})).unwrap())
        .unwrap();
    let mut parent = None;
    let mut assistants = Vec::new();
    let mut tools = Vec::new();
    for index in 0..3 {
        let u = lib
            .append_message(&s.id, parent.as_deref(), "user", "核对设定", &json!({}))
            .unwrap();
        let tool = lib
            .append_message(
                &s.id,
                Some(&u.id),
                "tool",
                &format!("第{index}轮完整结果"),
                &json!({}),
            )
            .unwrap();
        let a = lib
            .append_message(&s.id, Some(&tool.id), "assistant", "核对完成", &json!({}))
            .unwrap();
        tools.push(tool.id);
        assistants.push(a.id.clone());
        parent = Some(a.id);
        assert_eq!(
            lib.prune_tool_results(&s.id, 2).unwrap(),
            if index == 2 { 1 } else { 0 }
        );
    }
    let rows = lib.list_messages(&s.id).unwrap();
    for (i, id) in tools.iter().enumerate() {
        assert_eq!(
            rows.iter().find(|m| &m.id == id).unwrap().is_pruned,
            if i == 0 { 1 } else { 0 }
        );
    }
    lib.switch_branch(&s.id, &assistants[1]).unwrap();
    assert_eq!(lib.prune_tool_results(&s.id, 0).unwrap(), 1);
    assert_eq!(
        lib.list_messages(&s.id)
            .unwrap()
            .iter()
            .find(|m| m.id == tools[2])
            .unwrap()
            .is_pruned,
        0
    );
}

#[test]
fn epub_retains_editor_formatting_for_html_and_tiptap_json() {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"格式测试"})).unwrap())
        .unwrap();
    let n = lib
        .create_outline_node(from_value(json!({"projectId":p.id,"level":"chapter"})).unwrap())
        .unwrap();
    lib.save_blocks(&p.id,&n.id,from_value(json!([
        {"id":"html","content":"<h2>小标题</h2><hr><p><strong>灯</strong>与<em>海</em></p><blockquote><p>引文</p></blockquote><script>unsafe()</script>"},
        {"id":"json","content":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"甲 & 乙","marks":[{"type":"bold"}]}]}]}}
    ])).unwrap()).unwrap();
    let path = dir.path().join("格式.epub");
    export_manuscript(&lib, &p.id, "epub", path.to_str().unwrap(), "验收").unwrap();
    let mut zip = zip::ZipArchive::new(std::fs::File::open(path).unwrap()).unwrap();
    let mut body = String::new();
    zip.by_name("OEBPS/chapter_0.xhtml")
        .unwrap()
        .read_to_string(&mut body)
        .unwrap();
    for mark in [
        "<h2>小标题</h2>",
        "<hr/>",
        "<strong>灯</strong>",
        "<em>海</em>",
        "<blockquote>",
        "<strong>甲 &amp; 乙</strong>",
    ] {
        assert!(body.contains(mark), "{body}");
    }
    assert!(!body.contains("unsafe()"));
}

#[test]
fn json_null_moves_a_chapter_out_of_a_volume_and_survives_reopen() {
    let dir = tempdir().unwrap();
    let db = dir.path().join("library.db");
    let lib = Library::open(&db, dir.path().into()).unwrap();
    let project = lib
        .create_project(from_value(json!({"name":"试稿"})).unwrap())
        .unwrap();
    let volume = lib
        .create_outline_node(from_value(json!({"projectId":project.id,"level":"volume"})).unwrap())
        .unwrap();
    let chapter = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"parentId":volume.id,"level":"chapter"}))
                .unwrap(),
        )
        .unwrap();
    let unchanged = lib
        .update_outline_node(from_value(json!({"id":chapter.id,"title":"改题"})).unwrap())
        .unwrap();
    assert_eq!(unchanged.parent_id.as_deref(), Some(volume.id.as_str()));
    let moved = lib
        .update_outline_node(
            from_value(json!({"id":chapter.id,"parentId":null,"order":2})).unwrap(),
        )
        .unwrap();
    assert_eq!(moved.parent_id, None);
    lib.update_outline_node(from_value(json!({"id":volume.id,"level":"chapter"})).unwrap())
        .unwrap();
    drop(lib);
    let reopened = Library::open(&db, dir.path().into()).unwrap();
    let roots = reopened.load_outline(&project.id).unwrap().roots;
    assert_eq!(roots.len(), 2);
    assert_eq!(roots[1].id, chapter.id);
}

#[test]
fn import_preview_exposes_full_chapters_and_source_evidence_without_guessing_place_suffixes() {
    let dir = tempdir().unwrap();
    let source = dir.path().join("雾港来信.txt");
    std::fs::write(&source, "第一章 来信\n别让镇上的人看见我。\n林霜说道，先回家。\n第二章 归途\n他们走到青石镇。\n最后一行正文。\n").unwrap();
    let analyzed = analyze_txt_file(source.to_str().unwrap()).unwrap();
    assert_eq!(analyzed["totalChapters"], 2);
    assert_eq!(
        analyzed["volumes"][0]["chapters"][1]["title"],
        "第二章 归途"
    );
    assert!(analyzed["volumes"][0]["chapters"][1]["content"]
        .as_str()
        .unwrap()
        .contains("最后一行正文"));
    let candidates = analyzed["candidates"].as_array().unwrap();
    assert!(!candidates.iter().any(|item| item["name"] == "别让镇"));
    let place = candidates
        .iter()
        .find(|item| item["kind"] == "location")
        .unwrap();
    assert_eq!(place["name"], "青石镇");
    assert_eq!(place["detail"], "他们走到青石镇");
    let character = candidates
        .iter()
        .find(|item| item["kind"] == "character")
        .unwrap();
    assert_eq!(character["name"], "林霜");
    assert_eq!(character["detail"], "林霜说道，先回家");
}

#[test]
fn chinese_markdown_import_and_epub_preserve_paragraphs_and_characters() {
    let dir = tempdir().unwrap();
    let source = dir.path().join("章节.md");
    std::fs::write(&source, "第一章 灯\n甲段。\n\n乙段。\n").unwrap();
    assert_eq!(
        analyze_txt_file(source.to_str().unwrap()).unwrap()["suggestedTitle"],
        "章节"
    );
    let lib = Library::open(&dir.path().join("library.db"), dir.path().into()).unwrap();
    let project = lib
        .create_project(from_value(json!({"name":"灯 & 港"})).unwrap())
        .unwrap();
    let chapter = lib
        .create_outline_node(
            from_value(json!({"projectId":project.id,"title":"开篇","level":"chapter"})).unwrap(),
        )
        .unwrap();
    lib.create_outline_node(
        from_value(json!({"projectId":project.id,"title":"空章","level":"chapter"})).unwrap(),
    )
    .unwrap();
    lib.save_blocks(&project.id, &chapter.id, from_value(json!([{"id":"b","content":"<p>甲段 &amp; &#x1F600;。</p><p>乙段 &lt;灯&gt;。<br>换行</p>"}])).unwrap()).unwrap();
    let path = dir.path().join("试稿.epub");
    export_manuscript(
        &lib,
        &project.id,
        "epub",
        path.to_str().unwrap(),
        "测试作者",
    )
    .unwrap();
    let mut zip = zip::ZipArchive::new(std::fs::File::open(path).unwrap()).unwrap();
    let mut body = String::new();
    zip.by_name("OEBPS/chapter_0.xhtml")
        .unwrap()
        .read_to_string(&mut body)
        .unwrap();
    assert!(body.contains("<p>甲段 &amp; 😀。</p>"), "{body}");
    assert!(body.contains("<p>乙段 &lt;灯&gt;。<br/>换行</p>"), "{body}");
    assert!(zip.by_name("OEBPS/chapter_1.xhtml").is_err());
}

#[test]
fn scope_aliases_relationships_and_foreshadowing_remain_consistent() {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"甲书"})).unwrap())
        .unwrap();
    let sibling = lib
        .create_project(from_value(json!({"name":"乙书"})).unwrap())
        .unwrap();
    let other = lib
        .create_project(from_value(json!({"name":"异界"})).unwrap())
        .unwrap();
    // Standalone books cannot share; sharing needs a series.
    assert!(lib
        .create_character(json!({"projectId":other.id,"name":"孤影","scope":"series"}))
        .is_err());
    let series = lib
        .create_series(
            from_value(json!({"name":"雾港系列"})).unwrap(),
            &[p.id.clone(), sibling.id.clone()],
        )
        .unwrap();
    let person = lib.create_character(json!({"projectId":p.id,"name":"林霜","aliases":["阿霜"],"scope":"series","voiceConfig":{"engine":"xtts","voiceId":"local","speed":1,"pitch":0}})).unwrap();
    assert_eq!(person["scope"], "series");
    assert!(person.get("workspaceId").is_none());
    assert!(person["voiceConfig"].is_object());
    assert_eq!(
        lib.list_projects()
            .unwrap()
            .iter()
            .filter(|book| book.series_id.as_deref() == Some(series.id.as_str()))
            .count(),
        2
    );
    assert_eq!(
        lib.accept_character_proposal(&sibling.id, &json!({"name":"阿霜"}))
            .unwrap()["id"],
        person["id"]
    );
    assert!(lib
        .find_character_match(&other.id, &json!({"name":"阿霜"}))
        .unwrap()
        .is_none());
    assert!(lib.accept_character_proposal(&p.id,&json!({"name":"未确认","relationToActiveCharacters":[{"targetCharacterName":"不存在","relationType":"friend"}]})).is_err());
    assert_eq!(lib.list_characters(&p.id).unwrap().len(), 1);
    lib.accept_character_proposal(&p.id,&json!({"name":"顾舟","relationToActiveCharacters":[{"targetCharacterName":"阿霜","relationType":"friend"}]})).unwrap();
    assert_eq!(lib.list_relationships(&p.id).unwrap().len(), 1);
    assert!(lib.list_relationships(&other.id).unwrap().is_empty());
    let node = lib
        .create_outline_node(from_value(json!({"projectId":p.id,"level":"chapter"})).unwrap())
        .unwrap();
    let foreign = lib
        .create_outline_node(from_value(json!({"projectId":other.id,"level":"chapter"})).unwrap())
        .unwrap();
    let hook = lib
        .create_hook(json!({"projectId":p.id,"title":"钥匙","expectedNodeId":node.id}))
        .unwrap();
    lib.update_hook(json!({"id":hook["id"],"expectedNodeId":null}))
        .unwrap();
    assert!(lib.list_hooks(&p.id).unwrap()[0]["expectedNodeId"].is_null());
    assert!(lib
        .add_hook_breadcrumb(hook["id"].as_str().unwrap(), &foreign.id, "线索")
        .is_err());
    let plant = lib
        .accept_foreshadowing(
            &p.id,
            &json!({"nodeId":node.id,"action":"plant","description":"门后的信"}),
        )
        .unwrap();
    assert_eq!(lib.list_foreshadowing(&p.id).unwrap().len(), 1);
    assert!(lib.accept_foreshadowing(&other.id,&json!({"nodeId":foreign.id,"action":"payoff","linkedForeshadowId":plant["id"],"description":"揭晓"})).is_err());
    lib.accept_foreshadowing(&p.id,&json!({"nodeId":node.id,"action":"payoff","linkedForeshadowId":plant["id"],"description":"揭晓"})).unwrap();
    assert!(lib
        .list_foreshadowing(&p.id)
        .unwrap()
        .iter()
        .all(|f| f["resolved"] == true));
    assert!(lib
        .note_mention(&json!({"projectId":p.id,"nodeId":node.id,"name":"阿霜"}))
        .unwrap()["mention"]
        .is_null());
    let first = lib
        .note_mention(&json!({"projectId":p.id,"nodeId":node.id,"name":"旅人"}))
        .unwrap();
    let second = lib
        .note_mention(&json!({"projectId":p.id,"name":"旅人"}))
        .unwrap();
    assert_eq!(first["mention"]["id"], second["mention"]["id"]);
    lib.dismiss_mention(first["mention"]["id"].as_str().unwrap())
        .unwrap();
    assert!(lib
        .note_mention(&json!({"projectId":p.id,"name":"旅人"}))
        .unwrap()["mention"]
        .is_null());
    lib.trash_outline_node(&node.id).unwrap();
    assert!(lib.list_foreshadowing(&p.id).unwrap().is_empty());
    lib.save_blocks(
        &p.id,
        &node.id,
        from_value(json!([{"id":"last_save","content":"<p>离开前最后一句。</p>"}])).unwrap(),
    )
    .unwrap();
    lib.restore_outline_node(&node.id).unwrap();
    assert_eq!(
        lib.load_blocks(&p.id, &node.id).unwrap()[0].content,
        "<p>离开前最后一句。</p>"
    );
}

#[test]
fn downgrade_lifts_remaining_children_and_failed_batch_rolls_back() {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"甲"})).unwrap())
        .unwrap();
    let vol = lib
        .create_outline_node(from_value(json!({"projectId":p.id,"level":"volume"})).unwrap())
        .unwrap();
    let child = lib
        .create_outline_node(
            from_value(json!({"projectId":p.id,"parentId":vol.id,"level":"chapter"})).unwrap(),
        )
        .unwrap();
    lib.update_outline_node(from_value(json!({"id":vol.id,"level":"chapter"})).unwrap())
        .unwrap();
    assert!(lib
        .require_node(&p.id, &child.id)
        .unwrap()
        .parent_id
        .is_none());
    let inputs = from_value(json!([{"projectId":p.id,"title":"合法"},{"projectId":p.id,"parentId":"missing","title":"失败"}])).unwrap();
    assert!(lib.create_outline_batch(inputs).is_err());
    assert_eq!(lib.load_outline(&p.id).unwrap().roots.len(), 2);
}

#[test]
fn encoding_and_selected_archives_import_without_automatic_entities() {
    let dir = tempdir().unwrap();
    let text = "第一卷 雾港\n第一章 初见\n林霜说道，码头的灯亮了。\n第二章 来信\n顾舟问道，没人知道门后的秘密。";
    let utf16: Vec<u8> = [0xff, 0xfe]
        .into_iter()
        .chain(text.encode_utf16().flat_map(u16::to_le_bytes))
        .collect();
    let (gbk, _, _) = encoding_rs::GBK.encode(text);
    for (filename, bytes, encoding) in [
        ("旧稿.txt", gbk.into_owned(), "GBK / GB18030"),
        ("中文.md", utf16, "UTF-16LE"),
    ] {
        let file = dir.path().join(filename);
        std::fs::write(&file, bytes).unwrap();
        let analyzed = analyze_txt_file(file.to_str().unwrap()).unwrap();
        assert_eq!(analyzed["detectedEncoding"], encoding);
        assert_eq!(analyzed["totalChapters"], 2);
        let lib = Library::open(
            &dir.path().join(format!("{filename}.db")),
            dir.path().into(),
        )
        .unwrap();
        let raw = lib
            .import_txt(&json!({"projectName":"未勾选","volumes":analyzed["volumes"]}))
            .unwrap();
        assert!(lib.list_characters(&raw.id).unwrap().is_empty());
        let chosen = lib.import_txt(&json!({"projectName":"已勾选","volumes":analyzed["volumes"],"characters":[{"name":"林霜"}],"locations":[{"name":"码头"}],"hooks":[{"title":"门后的秘密"}]})).unwrap();
        assert_eq!(lib.list_characters(&chosen.id).unwrap().len(), 1);
        assert_eq!(lib.list_locations(&chosen.id).unwrap().len(), 1);
        assert_eq!(lib.list_hooks(&chosen.id).unwrap().len(), 1);
        let node = &lib.load_outline(&chosen.id).unwrap().roots[0].children[0];
        assert!(lib.load_blocks(&chosen.id, &node.id).unwrap()[0]
            .content
            .as_str()
            .unwrap()
            .contains("林霜说道"));
    }
}

#[test]
fn vault_keeps_books_and_chapters_with_colliding_file_names() {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let mut books = Vec::new();
    for index in 0..2 {
        let p = lib
            .create_project(from_value(json!({"name":"同名作品"})).unwrap())
            .unwrap();
        for chapter in 0..2 {
            let n = lib
                .create_outline_node(
                    from_value(json!({"projectId":p.id,"title":"同名章节","level":"chapter"}))
                        .unwrap(),
                )
                .unwrap();
            lib.save_blocks(
                &p.id,
                &n.id,
                from_value(
                    json!([{"id":"b","content":format!("作品{index}章节{chapter}独有正文")}]),
                )
                .unwrap(),
            )
            .unwrap();
        }
        books.push(p);
    }
    let vault = dir.path().join("vault");
    lib.set_vault_path(vault.to_str().unwrap()).unwrap();
    lib.sync_vault().unwrap();
    for p in books {
        let path = vault.join(format!("同名作品-{}", p.id)).join("Chapters");
        assert_eq!(std::fs::read_dir(path).unwrap().count(), 2);
    }
}

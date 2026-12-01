//! Story memory: chapter-anchored states, the manuscript index, summaries,
//! threads and proposals (docs/specs/AI_DESIGN.md §9).

use archilore_library::{Library, OutlineNodeInput, ProjectInput};
use serde_json::{from_value, json};

fn book() -> (tempfile::TempDir, Library, String, Vec<String>) {
    let dir = tempfile::tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港".into()),
            ..Default::default()
        })
        .unwrap()
        .id;
    let volume = lib
        .create_outline_node(
            from_value(json!({"projectId":project,"level":"volume","title":"第一卷"})).unwrap(),
        )
        .unwrap()
        .id;
    let chapters: Vec<OutlineNodeInput> = (1..=3)
        .map(|i| from_value(json!({"projectId":project,"parentId":volume,"level":"chapter","title":format!("第{i}章"),"order":i})).unwrap())
        .collect();
    let mut ids = vec![volume];
    ids.extend(
        lib.create_outline_batch(chapters)
            .unwrap()
            .into_iter()
            .map(|n| n.id),
    );
    (dir, lib, project, ids)
}

fn write(lib: &Library, project: &str, node: &str, paragraphs: &[&str]) {
    let html: String = paragraphs.iter().map(|p| format!("<p>{p}</p>")).collect();
    lib.save_blocks(
        project,
        node,
        from_value(json!([{"id":"b","content":html}])).unwrap(),
    )
    .unwrap();
}

#[test]
fn state_as_of_follows_reading_order_and_survives_reordering() {
    let (_dir, lib, project, ids) = book();
    let person = lib
        .create_character(json!({"projectId":project,"name":"林霜"}))
        .unwrap();
    let id = person["id"].as_str().unwrap();
    lib.add_state(&project, &json!({"subjectKind":"character","subjectId":id,"nodeId":ids[1],"aspect":"境界","value":"筑基"})).unwrap();
    lib.add_state(&project, &json!({"subjectKind":"character","subjectId":id,"nodeId":ids[3],"aspect":"境界","value":"金丹"})).unwrap();
    let at = |node: &str| {
        lib.state_as_of(&project, "character", Some(node)).unwrap()[id]["境界"].clone()
    };
    assert_eq!(at(&ids[2]), "筑基");
    assert_eq!(at(&ids[3]), "金丹");
    // Move chapter 3 before chapter 1: the breakthrough now comes first.
    lib.update_outline_node(from_value(json!({"id":ids[3],"order":0})).unwrap())
        .unwrap();
    assert_eq!(
        at(&ids[1]),
        "筑基",
        "chapter 1 now overrides the earlier breakthrough"
    );
    assert_eq!(
        lib.list_characters(&project).unwrap()[0]["currentState"]["境界"],
        "筑基"
    );
    let history = lib.list_states(&project, "character", id).unwrap();
    assert_eq!(history[0]["nodeTitle"], "第3章");
}

#[test]
fn the_index_rewrites_only_changed_paragraphs_and_finds_two_character_names() {
    let (_dir, lib, project, ids) = book();
    lib.create_character(json!({"projectId":project,"name":"林霜"}))
        .unwrap();
    write(
        &lib,
        &project,
        &ids[1],
        &["雨夜，林霜回到旧港。", "灯一盏盏熄灭。", "她推开仓库的门。"],
    );
    write(&lib, &project, &ids[2], &["第二天无事。"]);
    // Same prose again: nothing to rewrite. One paragraph edited: one row.
    assert_eq!(lib.index_chapter(&project, &ids[1]).unwrap(), 0);
    write(
        &lib,
        &project,
        &ids[1],
        &["雨夜，林霜回到旧港。", "灯一盏盏亮起。", "她推开仓库的门。"],
    );
    assert_eq!(
        lib.index_chapter(&project, &ids[1]).unwrap(),
        0,
        "save_blocks already indexed it"
    );
    let hits = lib.search_prose(&project, "盏盏亮起", None, 10).unwrap();
    assert_eq!(hits.len(), 1);
    assert!(lib
        .search_prose(&project, "盏盏熄灭", None, 10)
        .unwrap()
        .is_empty());
    let short = lib.search_prose(&project, "林霜", None, 10).unwrap();
    assert_eq!(short.len(), 1, "two characters fall back to a plain scan");
    let person = lib.list_characters(&project).unwrap()[0]["id"]
        .as_str()
        .unwrap()
        .to_string();
    let named = lib
        .mention_passages(&project, "character", &person, None, 5)
        .unwrap();
    assert_eq!(named.len(), 1);
    assert_eq!(named[0]["nodeTitle"], "第1章");
    // Before chapter 1 there is nothing.
    assert!(lib
        .mention_passages(&project, "character", &person, Some(&ids[1]), 5)
        .unwrap()
        .is_empty());
    // Trashed chapters drop out of search.
    lib.trash_outline_node(&ids[1]).unwrap();
    assert!(lib
        .search_prose(&project, "仓库的门", None, 10)
        .unwrap()
        .is_empty());
    assert!(lib
        .mention_passages(&project, "character", &person, None, 5)
        .unwrap()
        .is_empty());
}

#[test]
fn ensure_indexed_heals_files_changed_outside_the_library_and_new_names() {
    let (dir, lib, project, ids) = book();
    write(&lib, &project, &ids[1], &["沈默在码头等船。"]);
    assert_eq!(lib.ensure_indexed(&project).unwrap(), 0);
    // Another tool rewrote the block file directly.
    archilore_blocks::save_blocks(
        dir.path(),
        &project,
        &ids[1],
        from_value(json!([{"id":"b","content":"<p>沈默在码头放走了那条船。</p>"}])).unwrap(),
    )
    .unwrap();
    assert!(lib
        .search_prose(&project, "放走了", None, 5)
        .unwrap()
        .is_empty());
    assert_eq!(lib.ensure_indexed(&project).unwrap(), 1);
    assert_eq!(
        lib.search_prose(&project, "放走了", None, 5).unwrap().len(),
        1
    );
    // A character added later is found in prose written before.
    let person = lib
        .create_character(json!({"projectId":project,"name":"沈默"}))
        .unwrap();
    assert!(lib.ensure_indexed(&project).unwrap() >= 1);
    let named = lib
        .mention_passages(
            &project,
            "character",
            person["id"].as_str().unwrap(),
            None,
            5,
        )
        .unwrap();
    assert_eq!(named.len(), 1);
}

#[test]
fn author_summaries_are_kept_and_volume_summaries_go_stale() {
    let (_dir, lib, project, ids) = book();
    lib.save_volume_digest(
        &project,
        &ids[0],
        &json!({"summary":"第一卷：旧港风波。","brief":"旧港风波"}),
        "h0",
    )
    .unwrap();
    lib.save_chapter_digest(
        &project,
        &ids[1],
        &json!({"summary":"林霜回到旧港。随后遇见沈默。"}),
        "h1",
    )
    .unwrap();
    let rows = lib.rolling_summaries(&project).unwrap();
    let volume = rows
        .iter()
        .find(|r| r["nodeId"] == ids[0].as_str())
        .unwrap();
    assert_eq!(volume["stale"], true, "a chapter changed under the volume");
    let chapter = rows
        .iter()
        .find(|r| r["nodeId"] == ids[1].as_str())
        .unwrap();
    assert_eq!(chapter["brief"], "林霜回到旧港。");
    lib.save_author_summary(&project, &ids[2], "作者写的摘要。")
        .unwrap();
    lib.save_chapter_digest(&project, &ids[2], &json!({"summary":"模型的摘要"}), "h2")
        .unwrap();
    let rows = lib.rolling_summaries(&project).unwrap();
    let authored = rows
        .iter()
        .find(|r| r["nodeId"] == ids[2].as_str())
        .unwrap();
    assert_eq!(authored["summary"], "作者写的摘要。");
    assert_eq!(authored["stale"], true);
}

#[test]
fn proposals_write_nothing_until_accepted_and_threads_carry_foreshadowing() {
    let (_dir, lib, project, ids) = book();
    let person = lib
        .create_character(json!({"projectId":project,"name":"林霜"}))
        .unwrap();
    let state = lib
        .create_proposal(&project, "state", &json!({"subjectKind":"character","subjectId":person["id"],"nodeId":ids[2],"aspect":"所在","value":"旧港"}), "distill", Some(&ids[2]), Some(&ids[2]))
        .unwrap();
    let entry = lib
        .create_proposal(
            &project,
            "entry",
            &json!({"kind":"item","name":"铜钥匙","summary":"仓库钥匙"}),
            "session",
            None,
            None,
        )
        .unwrap();
    let plant = lib
        .create_proposal(
            &project,
            "thread",
            &json!({"action":"plant","nodeId":ids[1],"description":"没有寄出的信"}),
            "distill",
            Some(&ids[1]),
            Some(&ids[1]),
        )
        .unwrap();
    assert!(lib
        .state_as_of(&project, "character", None)
        .unwrap()
        .is_empty());
    assert!(lib.list_entries(&project).unwrap().is_empty());
    assert!(lib.list_hooks(&project).unwrap().is_empty());
    lib.accept_proposal(state["id"].as_str().unwrap(), None)
        .unwrap();
    lib.accept_proposal(
        entry["id"].as_str().unwrap(),
        Some(&json!({"kind":"item","name":"铜钥匙","summary":"作者改过的简介"})),
    )
    .unwrap();
    lib.accept_proposal(plant["id"].as_str().unwrap(), None)
        .unwrap();
    assert!(
        lib.accept_proposal(plant["id"].as_str().unwrap(), None)
            .is_err(),
        "only once"
    );
    assert_eq!(
        lib.state_as_of(&project, "character", None).unwrap()[person["id"].as_str().unwrap()]
            ["所在"],
        "旧港"
    );
    assert_eq!(
        lib.list_entries(&project).unwrap()[0]["summary"],
        "作者改过的简介"
    );
    let thread = &lib.list_hooks(&project).unwrap()[0];
    assert_eq!(thread["plantedNodeId"], ids[1].as_str());
    // A payoff resolves the thread; the outline shows both ends.
    lib.accept_foreshadowing(&project, &json!({"action":"payoff","nodeId":ids[3],"description":"信终于寄出","linkedForeshadowId":thread["id"]}))
        .unwrap();
    assert_eq!(lib.list_hooks(&project).unwrap()[0]["status"], "resolved");
    let outline = lib.reading_order(&project).unwrap();
    assert_eq!(outline[1].foreshadowing[0]["type"], "plant");
    assert_eq!(outline[3].foreshadowing[0]["type"], "payoff");
    // Re-finalizing drops the earlier run's pending proposals.
    let again = lib
        .create_proposal(&project, "state", &json!({"subjectKind":"character","subjectId":person["id"],"nodeId":ids[2],"aspect":"伤病","value":"左臂"}), "distill", Some(&ids[2]), Some(&ids[2]))
        .unwrap();
    assert_eq!(
        lib.discard_pending_proposals(&project, "distill", &ids[2])
            .unwrap(),
        1
    );
    assert!(lib
        .accept_proposal(again["id"].as_str().unwrap(), None)
        .is_err());
}

#[test]
fn entries_follow_the_series_scope_rule() {
    let (_dir, lib, project, _) = book();
    let entry = lib
        .create_entry(json!({"projectId":project,"kind":"faction","name":"青灯会","aliases":["灯会"],"summary":"港城的地下势力","scope":"series"}))
        .unwrap();
    assert_eq!(
        entry["scope"], "project",
        "a standalone book has no series to share with"
    );
    assert!(lib
        .find_entry_match(&project, &json!({"name":"灯会"}))
        .unwrap()
        .is_some());
    assert!(lib
        .create_entry(json!({"projectId":project,"kind":"spell","name":"x"}))
        .is_err());
}

#[test]
fn author_search_and_safe_replace_preserve_html_and_create_snapshots() {
    let (_dir, lib, project, ids) = book();
    lib.save_blocks(
        &project,
        &ids[1],
        from_value(json!([{
            "id": "b1",
            "content": "<p><span class=\"mention-capsule\" data-id=\"p1\">林霜</span>提着<strong>青霜剑</strong>走进雨夜。</p><p>林霜没有回头。</p>"
        }]))
        .unwrap(),
    )
    .unwrap();
    write(&lib, &project, &ids[2], &["第二天，林霜把剑放在桌上。"]);

    let found = lib
        .search_manuscript_for_author(&project, "林霜", 50)
        .unwrap();
    assert_eq!(found["totalHits"], 3);
    assert_eq!(found["totalMatches"], 3);
    assert_eq!(found["hits"][0]["nodeId"], ids[1]);
    assert_eq!(found["hits"][2]["nodeId"], ids[2]);

    // Replace only in chapter 1; HTML attributes (class, data-id) must not be touched.
    let replaced = lib
        .replace_in_manuscript(&project, "林霜", "沈清霜", &[ids[1].clone()])
        .unwrap();
    assert_eq!(replaced["totalReplacements"], 2);
    assert_eq!(replaced["chaptersChanged"], 1);
    let blocks = lib.load_blocks(&project, &ids[1]).unwrap();
    let html = blocks[0].content.as_str().unwrap();
    assert!(html.contains("data-id=\"p1\">沈清霜</span>"));
    assert!(html.contains("<strong>青霜剑</strong>"));
    assert!(html.contains("<p>沈清霜没有回头。</p>"));

    // Snapshot was auto-created before replacement and search index reflects the change.
    let snaps = lib.list_snapshots(&project, &ids[1]).unwrap();
    assert_eq!(snaps.len(), 1);
    assert_eq!(snaps[0]["reason"], "replace");
    assert_eq!(
        lib.search_manuscript_for_author(&project, "沈清霜", 10)
            .unwrap()["totalHits"],
        2
    );
    assert_eq!(
        lib.search_manuscript_for_author(&project, "林霜", 10)
            .unwrap()["totalHits"],
        1,
        "chapter 2 was untouched"
    );
}

#[test]
fn snapshots_deduplicate_prune_and_restore_without_losing_current_draft() {
    let (_dir, lib, project, ids) = book();
    write(&lib, &project, &ids[1], &["第一版正文。"]);
    let first = lib
        .create_snapshot(&project, &ids[1], "manual", "初稿")
        .unwrap();
    assert_eq!(first["deduplicated"], false);
    // Same content with auto reason deduplicates.
    let dup = lib
        .create_snapshot(&project, &ids[1], "finalize", "")
        .unwrap();
    assert_eq!(dup["deduplicated"], true);
    assert_eq!(dup["id"], first["id"]);

    // Edit chapter and restore back to first snapshot.
    write(&lib, &project, &ids[1], &["第二版大幅修改后的正文。"]);
    let restored = lib
        .restore_snapshot(&project, &ids[1], first["id"].as_str().unwrap())
        .unwrap();
    assert_eq!(restored["success"], true);
    assert_eq!(lib.chapter_prose(&project, &ids[1]).unwrap(), "第一版正文。");

    // Safety snapshot of second version was taken automatically before restore.
    let snaps = lib.list_snapshots(&project, &ids[1]).unwrap();
    assert_eq!(snaps.len(), 2);
    assert_eq!(snaps[0]["reason"], "restore");
    let safety = lib
        .get_snapshot(&project, snaps[0]["id"].as_str().unwrap())
        .unwrap();
    assert_eq!(safety["prose"], "第二版大幅修改后的正文。");

    // Auto snapshots prune beyond 30 while keeping manual ones.
    for i in 0..33 {
        write(&lib, &project, &ids[1], &[&format!("自动版本 {i}。")]);
        lib.create_snapshot(&project, &ids[1], "rewrite", "")
            .unwrap();
    }
    let after = lib.list_snapshots(&project, &ids[1]).unwrap();
    let auto_count = after.iter().filter(|s| s["reason"] != "manual").count();
    let manual_count = after.iter().filter(|s| s["reason"] == "manual").count();
    assert_eq!(auto_count, 30);
    assert_eq!(manual_count, 1);
}

#[test]
fn outline_reorder_moves_siblings_and_across_volumes_atomically() {
    let (_dir, lib, project, ids) = book();
    let vol2 = lib
        .create_outline_node(
            from_value(json!({"projectId":project,"level":"volume","title":"第二卷"})).unwrap(),
        )
        .unwrap()
        .id;
    // Move chapter 3 to index 0 inside volume 1 -> [第3章, 第1章, 第2章]
    let tree = lib
        .reorder_outline(&project, &ids[3], Some(&ids[0]), 0)
        .unwrap();
    let vol1_titles: Vec<&str> = tree.roots[0]
        .children
        .iter()
        .map(|n| n.title.as_str())
        .collect();
    assert_eq!(vol1_titles, vec!["第3章", "第1章", "第2章"]);

    // Move chapter 2 into volume 2
    let tree2 = lib
        .reorder_outline(&project, &ids[2], Some(&vol2), 0)
        .unwrap();
    assert_eq!(tree2.roots[0].children.len(), 2);
    assert_eq!(tree2.roots[1].children.len(), 1);
    assert_eq!(tree2.roots[1].children[0].id, ids[2]);

    // Volume cannot be nested inside another volume
    assert!(lib.reorder_outline(&project, &vol2, Some(&ids[0]), 0).is_err());

    // state_as_of_json returns structured map
    let person = lib
        .create_character(json!({"projectId":project,"name":"林霜"}))
        .unwrap();
    let pid = person["id"].as_str().unwrap();
    lib.add_state(&project, &json!({"subjectKind":"character","subjectId":pid,"nodeId":ids[3],"aspect":"所在","value":"旧港"})).unwrap();
    let map = lib
        .state_as_of_json(&project, "character", Some(&ids[1]))
        .unwrap();
    assert_eq!(map[pid]["所在"], "旧港");
}

#[test]
#[ignore = "performance smoke: run with --ignored"]
fn a_million_character_book_indexes_and_searches_quickly() {
    let (_dir, lib, project, _) = book();
    let volume = lib.reading_order(&project).unwrap()[0].id.clone();
    let chapters: Vec<OutlineNodeInput> = (0..400)
        .map(|i| from_value(json!({"projectId":project,"parentId":volume,"level":"chapter","title":format!("长{i}"),"order":10 + i})).unwrap())
        .collect();
    let ids: Vec<String> = lib
        .create_outline_batch(chapters)
        .unwrap()
        .into_iter()
        .map(|n| n.id)
        .collect();
    for (i, id) in ids.iter().enumerate() {
        let paras: Vec<String> = (0..30)
            .map(|p| {
                format!(
                    "第{i}章第{p}段，雨夜里港口的灯一盏盏亮起，船笛声远远传来。{}",
                    "风".repeat(60)
                )
            })
            .collect();
        let refs: Vec<&str> = paras.iter().map(String::as_str).collect();
        write(&lib, &project, id, &refs);
    }
    let started = std::time::Instant::now();
    let hits = lib
        .search_prose(&project, "第399章第29段", None, 5)
        .unwrap();
    assert_eq!(hits.len(), 1);
    assert!(
        started.elapsed().as_millis() < 50,
        "{:?}",
        started.elapsed()
    );
}

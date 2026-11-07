use archilore_agent::{authoring, metabolize_session};
use archilore_library::Library;
use serde_json::{from_value, json};

#[tokio::test]
async fn offline_authoring_provides_valid_drafts_without_writing_lore() {
    let dir = tempfile::tempdir().unwrap();
    let lib = Library::open(&dir.path().join("db"), dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    for kind in [
        "character",
        "location",
        "axiom",
        "names",
        "branding",
        "titles",
        "deai",
        "extract",
    ] {
        let data = json!({"projectId":p.id,"prompt":"山中客栈","text":"值得一提的是，山雨将至。","chapterText":"山雨将至。","style":"pure_de_ai","category":if kind=="names" {"character"}else{"power"},"count":4});
        let result = authoring(&lib, kind, data, Err("离线验收".into()))
            .await
            .unwrap();
        assert_eq!(result["usedFallback"], true, "{kind}: {result}");
        if ["character", "location"].contains(&kind) {
            assert!(
                result["proposal"]["visualAnchorPrompt"]
                    .as_str()
                    .unwrap()
                    .len()
                    > 0
            );
        }
        if kind == "names" {
            assert_eq!(result["candidates"].as_array().unwrap().len(), 4);
        }
    }
    assert!(lib.list_characters(&p.id).unwrap().is_empty());
    assert!(lib.list_locations(&p.id).unwrap().is_empty());
    assert!(lib.list_axioms(&p.id).unwrap().is_empty());
    assert!(authoring(
        &lib,
        "names",
        json!({"category":"invalid"}),
        Err("offline".into())
    )
    .await
    .is_err());
    assert!(authoring(
        &lib,
        "deai",
        json!({"projectId":p.id,"text":"正文","style":"invalid"}),
        Err("offline".into())
    )
    .await
    .is_err());
}

#[tokio::test]
async fn summaries_survive_reopen_and_do_not_confirm_candidate_entities() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("db");
    let lib = Library::open(&path, dir.path().into()).unwrap();
    let p = lib
        .create_project(from_value(json!({"name":"合成稿"})).unwrap())
        .unwrap();
    let n = lib
        .create_outline_node(
            from_value(json!({"projectId":p.id,"title":"开篇","level":"chapter"})).unwrap(),
        )
        .unwrap();
    let s = lib
        .create_session(from_value(json!({"projectId":p.id,"nodeId":n.id})).unwrap())
        .unwrap();
    let u = lib
        .append_message(&s.id, None, "user", "写旅人来到客栈", &json!({}))
        .unwrap();
    lib.append_message(
        &s.id,
        Some(&u.id),
        "assistant",
        "旅人推开了门。",
        &json!({}),
    )
    .unwrap();
    let result = metabolize_session(&lib, &s.id, Err("offline".into()))
        .await
        .unwrap();
    assert_eq!(result["digest"]["usedFallback"], true);
    assert!(lib.list_characters(&p.id).unwrap().is_empty());
    assert!(lib.list_relationships(&p.id).unwrap().is_empty());
    assert!(lib.list_foreshadowing(&p.id).unwrap().is_empty());
    drop(lib);
    let lib = Library::open(&path, dir.path().into()).unwrap();
    assert!(lib
        .get_session(&s.id)
        .unwrap()
        .unwrap()
        .context_summary
        .contains("旅人"));
    // A session memo describes the discussion; it never becomes the
    // chapter's 前情.
    assert!(lib.require_node(&p.id, &n.id).unwrap().ai_summary.is_none());
    assert!(lib.rolling_summaries(&p.id).unwrap().is_empty());
    lib.save_chapter_digest(&p.id, &n.id, &json!({"summary":"旅人推开了门"}), "hash")
        .unwrap();
    metabolize_session(&lib, &s.id, Err("offline".into()))
        .await
        .unwrap();
    assert_eq!(
        lib.rolling_summaries(&p.id).unwrap()[0]["summary"],
        "旅人推开了门"
    );
    lib.trash_outline_node(&n.id).unwrap();
    assert!(lib.rolling_summaries(&p.id).unwrap().is_empty());
}

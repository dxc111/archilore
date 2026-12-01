use archilore_library::{content_hash, BeatInput, Library, OutlineNodeInput, ProjectInput};
use serde_json::json;
use tempfile::tempdir;

fn open_lib() -> (tempfile::TempDir, Library) {
    let dir = tempdir().unwrap();
    let lib = Library::open(&dir.path().join("library.db"), dir.path().to_path_buf()).unwrap();
    (dir, lib)
}

#[test]
fn premise_and_synopsis_origins_flip_to_author_on_author_edit() {
    let (_dir, lib) = open_lib();
    let p = lib
        .create_project(ProjectInput {
            name: Some("云海归舟".into()),
            premise: Some("主角要横渡禁海找回失落的航图".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(p.premise_origin, "author");

    let p = lib.set_premise(&p.id, "AI 扩写后的总纲", "ai").unwrap();
    assert_eq!(p.premise_origin, "ai");

    let p = lib
        .save_project(ProjectInput {
            id: Some(p.id.clone()),
            premise: Some("作者微调后的总纲".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(p.premise_origin, "author");

    let vol = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(p.id.clone()),
            title: Some("第一卷 起航".into()),
            level: Some("volume".into()),
            synopsis: Some("AI 拟定的卷纲".into()),
            synopsis_origin: Some("ai".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(vol.synopsis_origin, "ai");

    let vol = lib
        .update_outline_node(OutlineNodeInput {
            id: Some(vol.id.clone()),
            synopsis: Some("作者修改后的卷纲".into()),
            ..Default::default()
        })
        .unwrap();
    assert_eq!(vol.synopsis_origin, "author");
}

#[test]
fn beats_crud_reorder_and_plan_chain() {
    let (_dir, lib) = open_lib();
    let p = lib
        .create_project(ProjectInput {
            name: Some("长夜灯塔".into()),
            premise: Some("守塔人在断联的冬夜里逐一排查诡异信号".into()),
            ..Default::default()
        })
        .unwrap();
    let vol = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(p.id.clone()),
            title: Some("第一卷 冻港".into()),
            level: Some("volume".into()),
            synopsis: Some("补给船失联，塔内人心惶惶".into()),
            ..Default::default()
        })
        .unwrap();
    let ch1 = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(p.id.clone()),
            parent_id: Some(Some(vol.id.clone())),
            title: Some("第一章 雾笛".into()),
            level: Some("chapter".into()),
            synopsis: Some("半夜雾笛自鸣，老钟表匠发现门锁被人动过".into()),
            ending: Some("门外雪地上只有一行走近却没有离开的脚印".into()),
            ..Default::default()
        })
        .unwrap();
    let ch2 = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(p.id.clone()),
            parent_id: Some(Some(vol.id.clone())),
            title: Some("第二章 煤油灯".into()),
            level: Some("chapter".into()),
            synopsis: Some("清点储藏室时少了一桶煤油".into()),
            ..Default::default()
        })
        .unwrap();

    let b1 = lib
        .create_beat(
            &p.id,
            &ch1.id,
            BeatInput {
                text: Some("雾笛在凌晨三点突然响起".into()),
                target_words: Some(600),
                ..Default::default()
            },
        )
        .unwrap();
    let b2 = lib
        .create_beat(
            &p.id,
            &ch1.id,
            BeatInput {
                text: Some("检查门锁发现铜栓有新划痕".into()),
                origin: Some("ai".into()),
                ..Default::default()
            },
        )
        .unwrap();
    assert_eq!(b1.origin, "author");
    assert_eq!(b2.origin, "ai");

    let reordered = lib
        .reorder_beats(&p.id, &ch1.id, &[b2.id.clone(), b1.id.clone()])
        .unwrap();
    assert_eq!(reordered[0].id, b2.id);
    assert_eq!(reordered[1].id, b1.id);

    let chain = lib.plan_chain(&p.id, Some(&ch1.id)).unwrap();
    assert_eq!(chain.premise, "守塔人在断联的冬夜里逐一排查诡异信号");
    assert_eq!(chain.volume.as_ref().unwrap().id, vol.id);
    assert_eq!(chain.chapter.as_ref().unwrap().id, ch1.id);
    assert_eq!(chain.next_chapter.as_ref().unwrap().id, ch2.id);
    assert_eq!(chain.beats.len(), 2);
}

#[test]
fn grouped_proposals_and_staleness_detection() {
    let (_dir, lib) = open_lib();
    let p = lib
        .create_project(ProjectInput {
            name: Some("测试书".into()),
            premise: Some("初始总纲".into()),
            ..Default::default()
        })
        .unwrap();
    let ch = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(p.id.clone()),
            title: Some("第一章".into()),
            level: Some("chapter".into()),
            synopsis: Some("旧章纲".into()),
            ..Default::default()
        })
        .unwrap();

    let hash = content_hash(&p.premise);
    let p1 = lib
        .create_grouped_proposal(
            &p.id,
            "premise",
            &json!({"premise": "扩写后的总纲"}),
            "expand",
            Some("turn-1"),
            None,
            Some("grp-1"),
            Some(&hash),
        )
        .unwrap();
    let p2 = lib
        .create_grouped_proposal(
            &p.id,
            "beats",
            &json!({"nodeId": ch.id, "beats": [{"text": "第一拍", "targetWords": 500}, {"text": "第二拍", "targetWords": 700}]}),
            "expand",
            Some("turn-1"),
            Some(&ch.id),
            Some("grp-1"),
            None,
        )
        .unwrap();

    assert!(!lib.proposal_is_stale(&p1).unwrap());
    lib.set_premise(&p.id, "作者改过的新总纲", "author").unwrap();
    assert!(lib.proposal_is_stale(&p1).unwrap());

    let group = lib.list_proposals_by_group(&p.id, "grp-1").unwrap();
    assert_eq!(group.len(), 2);
    assert_eq!(group[1]["id"], p2["id"]);

    let res = lib.accept_proposal_group(&p.id, "grp-1").unwrap();
    assert_eq!(res["count"], 2);
    let beats = lib.list_beats(&p.id, &ch.id).unwrap();
    assert_eq!(beats.len(), 2);
    assert_eq!(beats[0].origin, "ai");
}

#[test]
fn drafts_touches_and_chapter_reads_lifecycle() {
    let (_dir, lib) = open_lib();
    let p = lib
        .create_project(ProjectInput {
            name: Some("草稿与线索".into()),
            ..Default::default()
        })
        .unwrap();
    let ch = lib
        .create_outline_node(OutlineNodeInput {
            project_id: Some(p.id.clone()),
            title: Some("第一章".into()),
            level: Some("chapter".into()),
            ..Default::default()
        })
        .unwrap();
    let beat = lib
        .create_beat(
            &p.id,
            &ch.id,
            BeatInput {
                text: Some("主角捡到断剑".into()),
                ..Default::default()
            },
        )
        .unwrap();

    let drafts = lib
        .register_drafts(&p.id, &ch.id, Some(&beat.id), &["blk-1".into(), "blk-2".into()])
        .unwrap();
    assert_eq!(drafts.len(), 2);
    assert_eq!(lib.list_beats(&p.id, &ch.id).unwrap()[0].status, "drafted");

    let edited = lib
        .mark_blocks_edited(&p.id, &ch.id, &["blk-1".into()])
        .unwrap();
    assert_eq!(edited, 1);
    let confirmed = lib.confirm_all_drafts(&p.id, &ch.id).unwrap();
    assert_eq!(confirmed, 2);

    let hook = lib
        .create_hook(json!({
            "projectId": p.id,
            "title": "断剑来历",
            "plantedNodeId": ch.id,
        }))
        .unwrap();
    let touch = lib
        .record_thread_touch(
            &p.id,
            hook["id"].as_str().unwrap(),
            &ch.id,
            "advance",
            "剑柄刻字指向北境旧王庭",
            "author",
        )
        .unwrap();
    assert_eq!(touch.kind, "advance");
    assert_eq!(lib.list_thread_touches(&p.id, Some(&touch.thread_id)).unwrap().len(), 1);

    let read = lib
        .save_chapter_read(&p.id, &ch.id, "hash-abc", &json!({"verdict": "开篇抓人"}))
        .unwrap();
    let latest = lib.latest_chapter_read(&p.id, &ch.id).unwrap().unwrap();
    assert_eq!(latest.id, read.id);
    assert_eq!(latest.report["verdict"], "开篇抓人");
}

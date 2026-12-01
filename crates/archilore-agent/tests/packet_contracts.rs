//! Context packets for synthetic short, long and ultra-long books
//! (docs/specs/AI_DESIGN.md §3–§6). No model is called.

use archilore_agent::{
    build_packet, plan_budget, Budget, Mode, Packet, PacketError, PacketInput, Tier,
};
use archilore_library::{ChatMessage, ChatSessionInput, Library, OutlineNodeInput, ProjectInput};
use archilore_models::ModelCaps;
use serde_json::{from_value, json};
use std::sync::Arc;

struct Book {
    _dir: tempfile::TempDir,
    lib: Arc<Library>,
    project: String,
    /// The chapter being written.
    current: String,
}

fn chapter_text(i: usize, chars: usize) -> String {
    let sentence = format!("第{i}章里，雨一直下着，街灯照着湿漉漉的石板路。");
    let mut text = String::new();
    while text.chars().count() < chars {
        text.push_str(&sentence);
    }
    format!("<p>{text}</p>")
}

/// `volumes` × `per_volume` chapters. Chapters with prose get `prose_chars`
/// characters; every chapter before the current one has a summary.
fn book(
    volumes: usize,
    per_volume: usize,
    prose_chars: usize,
    characters: usize,
    template: &str,
) -> Book {
    let dir = tempfile::tempdir().unwrap();
    let lib = Arc::new(Library::open(&dir.path().join("db"), dir.path().into()).unwrap());
    let project = lib
        .create_project(ProjectInput {
            name: Some("雾港".into()),
            description: Some("港城调查员追查一封没有寄出的信。".into()),
            template: Some(template.into()),
            ..Default::default()
        })
        .unwrap()
        .id;
    lib.create_axiom(json!({"projectId":project,"title":"灯不灭","content":"港城的灯夜里不能全灭","enabled":true}))
        .unwrap();
    let mut ids = Vec::new();
    for i in 0..characters {
        let name = match i {
            0 => "林霜".to_string(),
            1 => "沈默".to_string(),
            2 => "顾舟".to_string(),
            _ => format!("路人{i}"),
        };
        let aliases = if i == 0 { json!(["霜儿"]) } else { json!([]) };
        let c = lib
            .create_character(json!({"projectId":project,"name":name,"aliases":aliases,"role":"supporting","summary":format!("{name}的一句话介绍"),"appearance":"青衣","constraints":["不能离开港城"]}))
            .unwrap();
        ids.push(c["id"].as_str().unwrap().to_string());
    }
    lib.create_location(json!({"projectId":project,"name":"旧客栈","summary":"门前有灯","rules":["子时后不许点灯"]}))
        .unwrap();
    let mut chapters = Vec::new();
    for v in 0..volumes {
        let parent = if volumes > 1 {
            Some(
                lib.create_outline_node(
                    from_value(json!({"projectId":project,"level":"volume","title":format!("第{}卷","一二三四五六七八九十".chars().nth(v).unwrap()),"order":v})).unwrap(),
                )
                .unwrap()
                .id,
            )
        } else {
            None
        };
        let batch: Vec<OutlineNodeInput> = (0..per_volume)
            .map(|c| {
                from_value(json!({"projectId":project,"parentId":parent,"level":"chapter","title":format!("第{}章", v * per_volume + c + 1),"synopsis":"雨夜追查","order":c}))
                    .unwrap()
            })
            .collect();
        chapters.extend(
            lib.create_outline_batch(batch)
                .unwrap()
                .into_iter()
                .map(|n| n.id),
        );
    }
    let current_index = chapters.len() - 2;
    for (i, id) in chapters.iter().enumerate().take(current_index + 1) {
        if prose_chars > 0 || i == current_index {
            let chars = if prose_chars > 0 { prose_chars } else { 600 };
            lib.save_blocks(
                &project,
                id,
                from_value(json!([{"id":format!("b{i}"),"content":chapter_text(i + 1, chars)}]))
                    .unwrap(),
            )
            .unwrap();
        }
        if i < current_index {
            lib.save_chapter_digest(&project, id, &json!({"summary":format!("第{}章：林霜在雨夜找到一条新线索，线索指向旧港。", i + 1)}), "h")
                .unwrap();
        }
    }
    let current = chapters[current_index].clone();
    let cast = [ids[0].clone(), ids[1].clone()];
    lib.update_outline_node(
        from_value(
            json!({"id":current,"characterIds":cast,"location":"旧客栈","timeline":"第三夜"}),
        )
        .unwrap(),
    )
    .unwrap();
    lib.create_relationship_for_tests(&project, &ids[0], &ids[2]);
    Book {
        _dir: dir,
        lib,
        project,
        current,
    }
}

trait TestRelations {
    fn create_relationship_for_tests(&self, project: &str, a: &str, b: &str);
}

impl TestRelations for Library {
    /// Relationships are created when a character proposal is accepted.
    fn create_relationship_for_tests(&self, project: &str, a: &str, _b: &str) {
        let name = self
            .list_characters(project)
            .unwrap()
            .into_iter()
            .find(|c| c["id"] == a)
            .unwrap()["name"]
            .clone();
        self.accept_character_proposal(
            project,
            &json!({"name":"新角色","summary":"测试","visualAnchorPrompt":"x","relationToActiveCharacters":[{"targetCharacterName":name,"relationType":"师徒","description":"多年前拜师"}]}),
        )
        .unwrap();
    }
}

fn budget(input: usize) -> Budget {
    plan_budget(
        ModelCaps {
            window: 1_000_000,
            max_output: 8192,
            known: true,
        },
        Tier::Full,
        4096,
        None,
        0,
    )
    .with_input(input)
}

fn packet(
    b: &Book,
    history: &[ChatMessage],
    request: &str,
    selection: Option<&str>,
    input: usize,
) -> Result<Packet, PacketError> {
    packet_with(b, history, request, selection, &[], input)
}

fn packet_with(
    b: &Book,
    history: &[ChatMessage],
    request: &str,
    selection: Option<&str>,
    attached: &[String],
    input: usize,
) -> Result<Packet, PacketError> {
    build_packet(
        &b.lib,
        &PacketInput {
            project_id: &b.project,
            node_id: Some(&b.current),
            mode: if selection.is_some() {
                Mode::Rewrite
            } else {
                Mode::Draft
            },
            history,
            request,
            selection,
            cursor: None,
            fallback: None,
            attached,
            draft_tail: None,
            tools: true,
            session_skills: &[],
        },
        &budget(input),
        0,
    )
}

#[test]
fn short_books_send_earlier_chapters_and_all_cards_in_the_stable_prefix() {
    let b = book(1, 12, 1600, 4, "short-story");
    let p = packet(&b, &[], "继续写", None, 49_152).unwrap();
    assert_eq!(p.provenance["profile"], "short");
    assert!(p.system.contains("【前文】"));
    assert!(p.system.contains("第1章里，雨一直下着"));
    assert!(p.system.contains("【设定】"));
    assert!(p.system.contains("【人物】路人3"));
    assert!(
        p.final_user.ends_with("【作者的话】\n继续写"),
        "task comes last"
    );
    assert!(p.final_user.contains("【本章已写（光标前）】"));
}

#[test]
fn long_books_select_relevant_cards_and_keep_the_rest_in_the_catalog() {
    let b = book(3, 40, 1200, 30, "novel");
    let p = packet(&b, &[], "让顾舟出场，和霜儿对话", None, 49_152).unwrap();
    assert_eq!(p.provenance["profile"], "long");
    assert!(p.tokens <= 49_152);
    assert!(p.system.contains("【设定目录】"));
    assert!(p.system.contains("- 人物｜路人17"));
    assert!(
        p.final_user.contains("【人物】林霜（别名：霜儿）"),
        "present cast"
    );
    assert!(
        p.final_user.contains("【人物】顾舟"),
        "named in the request"
    );
    assert!(p.final_user.contains("【地点】旧客栈"));
    assert!(
        !p.final_user.contains("【人物】路人17"),
        "unrelated characters stay in the catalog"
    );
    assert!(p.system.contains("【前情】"));
    assert!(p.system.contains("当前卷：第三卷"));
    assert!(p.final_user.contains("在场：林霜、沈默"));
    assert!(p.final_user.contains("故事内时间：第三夜"));
    assert!(p.final_user.contains("【下一章】"));
    assert!(
        !p.system.contains("createdAt") && !p.final_user.contains("updatedAt"),
        "no raw JSON"
    );
    // Every card is whole.
    for card in p
        .final_user
        .split("\n\n")
        .filter(|c| c.starts_with("【人物】"))
    {
        assert!(card.contains("一句话："), "cut card: {card}");
    }
}

#[test]
fn packets_are_deterministic_and_unrelated_edits_keep_the_system_prefix() {
    let b = book(3, 40, 1200, 30, "novel");
    let first = packet(&b, &[], "继续", None, 49_152).unwrap();
    let again = packet(&b, &[], "继续", None, 49_152).unwrap();
    assert_eq!(first.system, again.system);
    assert_eq!(first.final_user, again.final_user);
    let other = b
        .lib
        .list_characters(&b.project)
        .unwrap()
        .into_iter()
        .find(|c| c["name"] == "路人20")
        .unwrap();
    b.lib
        .update_character(
            json!({"id":other["id"],"backstory":"新写的来历","appearance":"改了外貌"}),
        )
        .unwrap();
    let after = packet(&b, &[], "换一句话", None, 49_152).unwrap();
    assert_eq!(
        first.system, after.system,
        "cache prefix survives an unrelated edit"
    );
}

#[test]
fn ultra_long_books_fit_every_tier_and_say_what_was_left_out() {
    let b = book(10, 60, 0, 200, "novel");
    for input in [49_152, 16_384] {
        let p = packet(&b, &[], "继续写", None, input).unwrap();
        assert!(p.tokens <= input, "{} > {input}", p.tokens);
        assert!(
            p.omissions.iter().any(|o| o.contains("前情")),
            "{:?}",
            p.omissions
        );
        assert!(p.final_user.contains("【人物】林霜"));
    }
}

#[test]
fn shrinking_budgets_keep_the_cast_by_dropping_levels_and_never_cut_the_authors_words() {
    let b = book(3, 40, 1200, 30, "novel");
    // The author pulls a crowd into the scene.
    let crowd: Vec<String> = b
        .lib
        .list_characters(&b.project)
        .unwrap()
        .iter()
        .filter(|c| c["name"].as_str().unwrap().starts_with("路人"))
        .map(|c| c["id"].as_str().unwrap().to_string())
        .collect();
    let selection = "她把信放回桌上，没有拆开。";
    let mut last_level = 0;
    for input in [40_000, 12_000, 6_000, 3_500] {
        let p = packet_with(&b, &[], "改得更克制", Some(selection), &crowd, input).unwrap();
        assert!(p.tokens <= input);
        let level = p.provenance["level"].as_u64().unwrap();
        assert!(
            level >= last_level,
            "detail only goes down as the budget shrinks"
        );
        last_level = level;
        if level > 0 {
            assert!(p
                .omissions
                .iter()
                .any(|o| o.contains(&format!("第 {level} 级"))));
        }
        if level < 5 {
            for name in ["路人3", "路人17", "路人29"] {
                assert!(
                    p.final_user.contains(name),
                    "{name} dropped at {input}/L{level}"
                );
            }
        }
        assert!(p.final_user.contains(&format!("【选段】\n{selection}")));
        assert!(p.final_user.ends_with("【作者的话】\n改得更克制"));
    }
    assert!(last_level >= 3, "small budgets switch to compact cards");
    let huge = "很长的选段。".repeat(2000);
    let err = packet(&b, &[], "改", Some(&huge), 1_800).unwrap_err();
    assert!(err.to_string().contains("窗口更大的模型"), "{err}");
}

#[test]
fn long_conversations_fold_in_blocks_and_alternate() {
    let b = book(1, 4, 400, 3, "novel");
    let session = b
        .lib
        .create_session(ChatSessionInput {
            project_id: Some(b.project.clone()),
            ..Default::default()
        })
        .unwrap();
    let mut parent: Option<String> = None;
    for i in 0..28 {
        let (role, content) = if i % 2 == 0 {
            (
                "user",
                if i == 0 {
                    "首要诉求：找到写信人".to_string()
                } else {
                    format!("作者第{i}轮")
                },
            )
        } else {
            ("assistant", format!("伴写第{i}轮"))
        };
        let m = b
            .lib
            .append_message(&session.id, parent.as_deref(), role, &content, &json!({}))
            .unwrap();
        parent = Some(m.id);
        if i == 3 {
            let t = b
                .lib
                .append_message(
                    &session.id,
                    parent.as_deref(),
                    "tool",
                    "{\"raw\":true}",
                    &json!({"kind":"tool_result"}),
                )
                .unwrap();
            parent = Some(t.id);
        }
    }
    let history = b.lib.active_path(&session.id).unwrap();
    let p = packet(&b, &history[..26], "继续", None, 49_152).unwrap();
    assert_eq!(p.history[0].0, "user");
    assert!(p.history[0].1.contains("【此前协商备忘】"));
    assert!(p.history[0].1.contains("首要诉求：找到写信人"));
    for pair in p.history.windows(2) {
        assert_ne!(pair[0].0, pair[1].0, "roles alternate");
    }
    assert!(
        p.history.iter().all(|(_, c)| !c.contains("\"raw\"")),
        "tool rows stay out"
    );
    let later = packet(&b, &history[..28], "继续", None, 49_152).unwrap();
    assert_eq!(
        p.history[0], later.history[0],
        "fold boundary moves in blocks"
    );
}

#[test]
fn planning_with_a_chapter_open_sees_the_existing_outline() {
    // 真机：打开第一章时规划，模型看不到已有章节，把“第一章”又提议新建一遍
    let b = book(2, 3, 400, 3, "novel");
    let plan = |mode: Mode| {
        build_packet(
            &b.lib,
            &PacketInput {
                project_id: &b.project,
                node_id: Some(&b.current),
                mode,
                history: &[],
                request: "再规划两章",
                selection: None,
                cursor: None,
                fallback: None,
                attached: &[],
                draft_tail: None,
                tools: true,
                session_skills: &[],
            },
            &budget(49_152),
            0,
        )
        .unwrap()
    };
    let p = plan(Mode::Plan);
    let d = plan(Mode::Draft);
    assert!(p.final_user.contains("【大纲】"), "{}", p.final_user);
    for title in ["第一卷", "第二卷", "第1章", "第6章"] {
        assert!(
            p.final_user.contains(title),
            "outline lists {title}: {}",
            p.final_user.split("【大纲】").nth(1).unwrap_or("")
        );
    }
    assert!(
        p.final_user.contains("- 第一卷（id："),
        "volumes carry the id that new chapters go under"
    );
    assert_eq!(
        p.system, d.system,
        "switching between Draft and Plan preserves the cached system prefix"
    );
    assert!(
        !d.system.contains("【大纲】") && !d.final_user.contains("【大纲】"),
        "drafting keeps its prefix and does not inject full outline"
    );
}

#[test]
fn a_short_conversation_that_fits_is_sent_whole() {
    // 真机：一轮续写后改写选段，两条消息就被说成“对话太长，只带了结尾”
    let b = book(1, 4, 400, 3, "novel");
    let session = b
        .lib
        .create_session(ChatSessionInput {
            project_id: Some(b.project.clone()),
            ..Default::default()
        })
        .unwrap();
    let draft = "林霜坐下，目光扫过茶楼昏暗的角落。".repeat(40);
    let user = b
        .lib
        .append_message(&session.id, None, "user", "续写下一段", &json!({}))
        .unwrap();
    b.lib
        .append_message(&session.id, Some(&user.id), "assistant", &draft, &json!({}))
        .unwrap();
    let history = b.lib.active_path(&session.id).unwrap();
    for selection in [None, Some("老周微微皱眉。")] {
        let p = packet(&b, &history, "再看看", selection, 49_152).unwrap();
        assert_eq!(p.history.len(), 2);
        assert_eq!(p.history[1].1, draft, "the draft is not cut");
        assert!(
            p.omissions.iter().all(|o| !o.contains("对话太长")),
            "{:?}",
            p.omissions
        );
    }
}

#[test]
fn story_memory_reaches_the_packet_as_of_this_chapter() {
    let b = book(3, 40, 400, 6, "novel");
    let chars = b.lib.list_characters(&b.project).unwrap();
    let id = |name: &str| {
        chars.iter().find(|c| c["name"] == name).unwrap()["id"]
            .as_str()
            .unwrap()
            .to_string()
    };
    let order = b.lib.reading_order(&b.project).unwrap();
    let chapters: Vec<_> = order.iter().filter(|n| n.level == "chapter").collect();
    let current = chapters.iter().position(|n| n.id == b.current).unwrap();
    // A state before the chapter and one after it.
    b.lib.add_state(&b.project, &json!({"subjectKind":"character","subjectId":id("林霜"),"nodeId":chapters[3].id,"aspect":"所在","value":"旧港"})).unwrap();
    b.lib.add_state(&b.project, &json!({"subjectKind":"character","subjectId":id("林霜"),"nodeId":chapters[current + 1].id,"aspect":"所在","value":"京城"})).unwrap();
    b.lib.create_entry(json!({"projectId":b.project,"kind":"faction","name":"青灯会","summary":"港城的地下势力"})).unwrap();
    b.lib.create_entry(json!({"projectId":b.project,"kind":"item","name":"铜钥匙","summary":"仓库钥匙","contextMode":"never"})).unwrap();
    b.lib.create_axiom(json!({"projectId":b.project,"title":"潮汐禁令","content":"大潮夜不许出海","contextMode":"auto"})).unwrap();
    b.lib
        .update_character(json!({"id":id("路人4"),"contextMode":"never"}))
        .unwrap();
    // An earlier chapter names 顾舟; a finished volume has its own summary.
    b.lib
        .save_blocks(
            &b.project,
            &chapters[5].id,
            from_value(json!([{"id":"x","content":"<p>顾舟在雨里等了一夜。</p>"}])).unwrap(),
        )
        .unwrap();
    let first_volume = order.iter().find(|n| n.level == "volume").unwrap();
    b.lib
        .save_volume_digest(
            &b.project,
            &first_volume.id,
            &json!({"summary":"第一卷：林霜追查到旧港。","brief":"追查到旧港"}),
            "c",
        )
        .unwrap();

    let p = packet(&b, &[], "顾舟提起青灯会和铜钥匙，路人4也在", None, 49_152).unwrap();
    assert!(
        p.final_user.contains("状态（截至本章）：所在 旧港"),
        "{}",
        p.final_user
    );
    assert!(!p.final_user.contains("京城"), "later states stay out");
    assert!(p.final_user.contains("【势力】青灯会"));
    assert!(
        !p.final_user.contains("铜钥匙") || !p.final_user.contains("【物品】铜钥匙"),
        "never means never"
    );
    assert!(!p.system.contains("铜钥匙"));
    assert!(!p.final_user.contains("【人物】路人4"));
    assert!(p.final_user.contains("【前文提及】"));
    assert!(p.final_user.contains("顾舟在雨里等了一夜"));
    assert!(
        !p.system.contains("潮汐禁令"),
        "an auto rule is not resident"
    );
    assert!(!p.final_user.contains("潮汐禁令"));
    let tide = packet(&b, &[], "这一场写潮汐禁令", None, 49_152).unwrap();
    assert!(tide.final_user.contains("【规则】潮汐禁令：大潮夜不许出海"));
    assert!(p
        .system
        .contains("已完成的卷：\n第一卷：第一卷：林霜追查到旧港。"));
    assert!(
        !p.system.contains("第1章："),
        "a summarized volume stands for its chapters"
    );
}

#[test]
fn technique_packs_follow_the_book_and_stay_below_its_rules() {
    let b = book(1, 4, 400, 3, "novel");
    let opened = b.lib.open_project(&b.project).unwrap().unwrap();
    let mut settings = opened.project.settings.clone();
    settings["skills"] =
        json!([{"name":"去套话","mode":"always"},{"name":"开篇三章","mode":"auto"}]);
    b.lib
        .save_project(ProjectInput {
            id: Some(b.project.clone()),
            settings: Some(settings),
            ..Default::default()
        })
        .unwrap();
    let p = packet(&b, &[], "继续写", None, 49_152).unwrap();
    assert!(p.system.contains("【写作技法（写法参考）】\n### 去套话"));
    assert!(p.system.contains("- 开篇三章："), "auto packs are listed");
    assert!(
        !p.system.contains("连载读者在前三章决定"),
        "auto packs are not inlined"
    );
    assert!(p.system.contains("本书规则与文风 > 写作技法"));
    let names: Vec<_> = p.provenance["skills"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| s["name"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(names, ["去套话", "开篇三章"]);
}

#[test]
fn plan_layer_preserves_long_premise_synopses_and_beats_without_silent_clipping() {
    let b = book(1, 3, 200, 3, "novel");
    let premise_tail = "【总纲尾标-不得截断】";
    let long_premise = format!("{}{}", "北境雪原的旧誓言。".repeat(45), premise_tail);
    b.lib.set_premise(&b.project, &long_premise, "author").unwrap();

    let chapter_tail = "【章纲尾标-不得截断】";
    let long_synopsis = format!("{}{}", "主角在客栈里拆开密信。".repeat(40), chapter_tail);
    b.lib
        .update_outline_node(OutlineNodeInput {
            id: Some(b.current.clone()),
            synopsis: Some(long_synopsis),
            ending: Some("窗外响起三声短促的马蹄".into()),
            ..Default::default()
        })
        .unwrap();

    let order = b.lib.reading_order(&b.project).unwrap();
    let idx = order.iter().position(|n| n.id == b.current).unwrap();
    let next_id = order[idx + 1].id.clone();
    let next_tail = "【下章尾标-不得截断】";
    let long_next = format!("{}{}", "次日黎明众人启程赴关。".repeat(25), next_tail);
    b.lib
        .update_outline_node(OutlineNodeInput {
            id: Some(next_id),
            synopsis: Some(long_next),
            synopsis_origin: Some("ai".into()),
            ..Default::default()
        })
        .unwrap();

    b.lib
        .create_beat(
            &b.project,
            &b.current,
            archilore_library::BeatInput {
                text: Some("小二送来烫好的黄酒，顺手递出一张折叠的纸条".into()),
                target_words: Some(500),
                ..Default::default()
            },
        )
        .unwrap();

    let p = packet(&b, &[], "按第一拍起草", None, 49_152).unwrap();
    assert!(p.final_user.contains("【大纲与节拍】"), "{}", p.final_user);
    assert!(p.final_user.contains(premise_tail), "premise must not be clipped at 300 chars");
    assert!(p.final_user.contains(chapter_tail), "chapter synopsis must not be clipped at 300 chars");
    assert!(p.final_user.contains(next_tail), "next chapter synopsis must not be clipped at 160 chars");
    assert!(p.final_user.contains("窗外响起三声短促的马蹄"));
    assert!(p.final_user.contains("小二送来烫好的黄酒"));
    assert!(p.final_user.contains("AI草案"));
}


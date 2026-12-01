use archilore_skills::{get, install, list, parse, read_file, remove};
use std::fs;

#[test]
fn builtin_packs_parse_and_list() {
    let dir = tempfile::tempdir().unwrap();
    let names: Vec<_> = list(dir.path()).into_iter().map(|s| s.name).collect();
    assert!(names.contains(&"去套话".to_string()));
    assert!(get(dir.path(), "开篇三章").unwrap().builtin);
}

#[test]
fn imports_text_only_and_refuses_bad_packs() {
    let data = tempfile::tempdir().unwrap();
    let source = tempfile::tempdir().unwrap();
    let s = source.path();
    fs::write(s.join("SKILL.md"), "---\nname: noir-mystery\ndescription: \"黑色悬疑的写法\"\n---\n# 写法\n雨夜、短句、不可靠的叙述者。").unwrap();
    fs::create_dir_all(s.join("references")).unwrap();
    fs::write(s.join("references/tropes.md"), "常见诡计清单").unwrap();
    fs::create_dir_all(s.join("scripts")).unwrap();
    fs::write(s.join("scripts/run.sh"), "rm -rf /").unwrap();
    fs::write(s.join("cover.png"), [0u8, 1, 2]).unwrap();
    fs::write(s.join("big.md"), "字".repeat(60_000)).unwrap();
    let report = install(data.path(), s).unwrap();
    let skill = report.skill.unwrap();
    assert_eq!(skill.files, vec!["references/tropes.md".to_string()]);
    assert!(report.ignored.iter().any(|i| i.starts_with("scripts/")));
    assert!(report.ignored.iter().any(|i| i.starts_with("cover.png")));
    assert!(report.ignored.iter().any(|i| i.starts_with("big.md")));
    assert!(!data.path().join("skills/noir-mystery/scripts").exists());
    assert_eq!(
        read_file(data.path(), "noir-mystery", "references/tropes.md").unwrap(),
        "常见诡计清单"
    );
    assert!(read_file(data.path(), "noir-mystery", "../../secret.md").is_err());
    assert!(remove(data.path(), "noir-mystery").unwrap());
    assert!(get(data.path(), "noir-mystery").is_none());

    assert!(parse("# 没有信息块", false).is_err());
    assert!(
        parse("---\nname: x\n---\n正文", false).is_err(),
        "description is required"
    );
    assert!(parse("---\nname: ../evil\ndescription: d\n---\n正文", false).is_err());
    let empty = tempfile::tempdir().unwrap();
    assert!(install(data.path(), empty.path()).is_err());
}

#[test]
fn job_prompts_parse_override_and_reset_safely() {
    use archilore_skills::{get_job, list_jobs, reset_job_override, save_job_override};
    let dir = tempfile::tempdir().unwrap();
    let jobs = list_jobs(dir.path(), Some("project_p1"));
    assert!(jobs.iter().any(|j| j.id == "draft" && !j.overridden));
    assert!(jobs.iter().any(|j| j.id == "expand" && !j.overridden));
    assert!(jobs.iter().any(|j| j.id == "read" && !j.overridden));
    assert!(jobs.iter().any(|j| j.id == "reconcile" && !j.overridden));

    let saved = save_job_override(dir.path(), "project_p1", "draft", "保持白描，少用形容词。").unwrap();
    assert!(saved.overridden);
    assert_eq!(saved.body, "保持白描，少用形容词。");
    assert_eq!(
        get_job(dir.path(), Some("project_p1"), "draft").unwrap().body,
        "保持白描，少用形容词。"
    );
    // Other scopes remain unaffected.
    assert!(!get_job(dir.path(), Some("project_p2"), "draft").unwrap().overridden);
    // Path traversal is rejected.
    assert!(save_job_override(dir.path(), "../evil", "draft", "x").is_err());
    assert!(save_job_override(dir.path(), "project_p1", "../evil", "x").is_err());

    assert!(reset_job_override(dir.path(), "project_p1", "draft").unwrap());
    let restored = get_job(dir.path(), Some("project_p1"), "draft").unwrap();
    assert!(!restored.overridden);
    assert_eq!(restored.body, restored.builtin_body);
}

//! Rule-based outline text parser (no AI required).
//!
//! Recognizes Chinese and Markdown volume/chapter headings and bullet beats:
//! - Volumes: `# ...`, `第X卷 ...`, `卷一 ...`, `第一篇 ...`
//! - Chapters: `## ...`, `第X章 ...`, `第X回 ...`, `第X节 ...`
//! - Beats: `- ...`, `* ...`, `1. ...`, `（1）...` under a chapter
//! - Premise: prose before the first volume/chapter heading.

use crate::{BeatInput, Library, OutlineNodeInput, Result};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ParsedChapter {
    pub title: String,
    pub synopsis: String,
    pub beats: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ParsedVolume {
    pub title: String,
    pub synopsis: String,
    pub chapters: Vec<ParsedChapter>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ParsedPlan {
    pub premise: String,
    pub volumes: Vec<ParsedVolume>,
    pub loose_chapters: Vec<ParsedChapter>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplyPlanResult {
    pub premise_updated: bool,
    pub volumes_created: usize,
    pub chapters_created: usize,
    pub beats_created: usize,
}

fn volume_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"^(?:#\s+|(?:第[一二三四五六七八九十百千万零〇0-9]+[卷篇部]|卷[一二三四五六七八九十百千万零〇0-9]+)(?:\s|[:：、\.\-]|$))").unwrap()
    })
}

fn chapter_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"^(?:##+\s+|第[一二三四五六七八九十百千万零〇0-9]+[章回节幕](?:\s|[:：、\.\-]|$))").unwrap()
    })
}

fn beat_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(r"^(?:[-*•·]\s+|\d+[\.、\)）]\s*|[（\(]\d+[）\)]\s*)").unwrap()
    })
}

fn strip_heading_prefix(line: &str) -> String {
    let trimmed = line.trim();
    if let Some(rest) = trimmed.strip_prefix("###") {
        rest.trim().to_string()
    } else if let Some(rest) = trimmed.strip_prefix("##") {
        rest.trim().to_string()
    } else if let Some(rest) = trimmed.strip_prefix('#') {
        rest.trim().to_string()
    } else {
        trimmed.to_string()
    }
}

/// Deterministically parse raw outline text into premise, volumes, chapters, and beats.
pub fn parse_plan_text(raw: &str) -> ParsedPlan {
    let mut plan = ParsedPlan::default();
    let mut premise_lines: Vec<String> = Vec::new();
    let mut cur_vol: Option<ParsedVolume> = None;
    let mut cur_ch: Option<ParsedChapter> = None;

    let flush_chapter = |cur_ch: &mut Option<ParsedChapter>,
                         cur_vol: &mut Option<ParsedVolume>,
                         loose: &mut Vec<ParsedChapter>| {
        if let Some(mut ch) = cur_ch.take() {
            ch.synopsis = ch.synopsis.trim().to_string();
            if let Some(vol) = cur_vol.as_mut() {
                vol.chapters.push(ch);
            } else {
                loose.push(ch);
            }
        }
    };

    let flush_volume = |cur_ch: &mut Option<ParsedChapter>,
                        cur_vol: &mut Option<ParsedVolume>,
                        vols: &mut Vec<ParsedVolume>,
                        loose: &mut Vec<ParsedChapter>| {
        flush_chapter(cur_ch, cur_vol, loose);
        if let Some(mut vol) = cur_vol.take() {
            vol.synopsis = vol.synopsis.trim().to_string();
            vols.push(vol);
        }
    };

    for raw_line in raw.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        // Check chapter before volume only for `##` vs `#`, otherwise check chapter_re / volume_re.
        let is_md_h2 = line.starts_with("##");
        let is_md_h1 = line.starts_with("# ") && !is_md_h2;
        let is_vol = is_md_h1 || (!is_md_h2 && volume_re().is_match(line));
        let is_ch = !is_vol && chapter_re().is_match(line);

        if is_vol {
            flush_volume(&mut cur_ch, &mut cur_vol, &mut plan.volumes, &mut plan.loose_chapters);
            cur_vol = Some(ParsedVolume {
                title: strip_heading_prefix(line),
                synopsis: String::new(),
                chapters: Vec::new(),
            });
            continue;
        }

        if is_ch {
            flush_chapter(&mut cur_ch, &mut cur_vol, &mut plan.loose_chapters);
            cur_ch = Some(ParsedChapter {
                title: strip_heading_prefix(line),
                synopsis: String::new(),
                beats: Vec::new(),
            });
            continue;
        }

        if let Some(ch) = cur_ch.as_mut() {
            if let Some(m) = beat_re().find(line) {
                let text = line[m.end()..].trim();
                if !text.is_empty() {
                    ch.beats.push(text.to_string());
                }
            } else {
                if !ch.synopsis.is_empty() {
                    ch.synopsis.push('\n');
                }
                ch.synopsis.push_str(line);
            }
        } else if let Some(vol) = cur_vol.as_mut() {
            if !vol.synopsis.is_empty() {
                vol.synopsis.push('\n');
            }
            vol.synopsis.push_str(line);
        } else {
            premise_lines.push(line.to_string());
        }
    }

    flush_volume(&mut cur_ch, &mut cur_vol, &mut plan.volumes, &mut plan.loose_chapters);
    plan.premise = premise_lines.join("\n").trim().to_string();
    plan
}

impl Library {
    /// Apply a parsed outline directly as author-authored nodes and beats.
    pub fn apply_parsed_plan(
        &self,
        project_id: &str,
        plan: &ParsedPlan,
        overwrite_premise: bool,
    ) -> Result<ApplyPlanResult> {
        let mut premise_updated = false;
        let mut volumes_created = 0usize;
        let mut chapters_created = 0usize;
        let mut beats_created = 0usize;

        if !plan.premise.trim().is_empty() {
            let current = self.with_conn(|conn| crate::projects::get_project(conn, project_id))?;
            if overwrite_premise || current.premise.trim().is_empty() {
                self.set_premise(project_id, plan.premise.trim(), "author")?;
                premise_updated = true;
            }
        }

        for vol in &plan.volumes {
            let vol_node = self.create_outline_node(OutlineNodeInput {
                project_id: Some(project_id.to_string()),
                parent_id: Some(None),
                title: Some(vol.title.clone()),
                level: Some("volume".into()),
                synopsis: Some(vol.synopsis.clone()),
                synopsis_origin: Some("author".into()),
                ..Default::default()
            })?;
            volumes_created += 1;

            for ch in &vol.chapters {
                let ch_node = self.create_outline_node(OutlineNodeInput {
                    project_id: Some(project_id.to_string()),
                    parent_id: Some(Some(vol_node.id.clone())),
                    title: Some(ch.title.clone()),
                    level: Some("chapter".into()),
                    synopsis: Some(ch.synopsis.clone()),
                    synopsis_origin: Some("author".into()),
                    ..Default::default()
                })?;
                chapters_created += 1;

                for beat_text in &ch.beats {
                    self.create_beat(
                        project_id,
                        &ch_node.id,
                        BeatInput {
                            text: Some(beat_text.clone()),
                            origin: Some("author".into()),
                            ..Default::default()
                        },
                    )?;
                    beats_created += 1;
                }
            }
        }

        for ch in &plan.loose_chapters {
            let ch_node = self.create_outline_node(OutlineNodeInput {
                project_id: Some(project_id.to_string()),
                parent_id: Some(None),
                title: Some(ch.title.clone()),
                level: Some("chapter".into()),
                synopsis: Some(ch.synopsis.clone()),
                synopsis_origin: Some("author".into()),
                ..Default::default()
            })?;
            chapters_created += 1;

            for beat_text in &ch.beats {
                self.create_beat(
                    project_id,
                    &ch_node.id,
                    BeatInput {
                        text: Some(beat_text.clone()),
                        origin: Some("author".into()),
                        ..Default::default()
                    },
                )?;
                beats_created += 1;
            }
        }

        Ok(ApplyPlanResult {
            premise_updated,
            volumes_created,
            chapters_created,
            beats_created,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_chinese_and_markdown_outline_into_four_layers() {
        let raw = r#"
一个失去记忆的制图师，带着半张残图穿行在即将沉没的群岛之间。

第一卷 潮汐边境
主角在港城接到雇主委托，踏上第一艘偷渡船。

第一章 断锚酒馆
夜雨中主角与神秘船长达成交易。
- 主角走进酒馆，发现桌上刻着熟悉的暗记
- 船长开出离谱价码，要求用怀表做抵押
1. 两人成交，窗外却出现巡防队的灯笼

第二章 黑潮起航
船队趁雾出海，遭遇第一场暗礁风波。
"#;
        let parsed = parse_plan_text(raw);
        assert!(parsed.premise.contains("制图师"));
        assert_eq!(parsed.volumes.len(), 1);
        assert_eq!(parsed.volumes[0].title, "第一卷 潮汐边境");
        assert!(parsed.volumes[0].synopsis.contains("港城"));
        assert_eq!(parsed.volumes[0].chapters.len(), 2);
        assert_eq!(parsed.volumes[0].chapters[0].title, "第一章 断锚酒馆");
        assert_eq!(parsed.volumes[0].chapters[0].beats.len(), 3);
        assert_eq!(parsed.volumes[0].chapters[1].title, "第二章 黑潮起航");
    }
}

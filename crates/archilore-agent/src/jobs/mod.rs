//! Narrative jobs: each task declares its recipe, tool policy, turn cap,
//! model slot, and output contract. Instruction text lives in
//! `crates/archilore-skills/builtin/jobs/<id>/SKILL.md` so authors can view,
//! copy, and customize it without changing tool enforcement or priority.

use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ModelSlot {
    Draft,
    Check,
    Distill,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OutputContract {
    Chat,
    ProseDraft,
    Rewrite,
    Proposals,
    Findings,
    Json,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Recipe {
    pub include_book: bool,
    pub include_catalog: bool,
    pub include_memory: bool,
    pub include_cards: bool,
    pub include_plan: bool,
    pub include_prose: bool,
    pub prose_before: usize,
    pub wants_background: bool,
}

pub trait Job: Sync {
    fn id(&self) -> &'static str;
    fn recipe(&self) -> Recipe;
    fn tool_policy(&self) -> Option<&'static [&'static str]>;
    fn max_turns(&self) -> usize;
    fn model_slot(&self) -> ModelSlot;
    fn output(&self) -> OutputContract;
    fn output_want(&self, selection_tokens: usize) -> usize;
    fn fallback_instruction(&self) -> &'static str;

    /// Load instruction from built-in or author-overridden SKILL.md.
    /// Returns `(body, overridden)`.
    fn instruction(&self, data_root: Option<&Path>, scope_key: Option<&str>) -> (String, bool) {
        if let Some(root) = data_root {
            if let Some(prompt) = archilore_skills::get_job(root, scope_key, self.id()) {
                return (prompt.body, prompt.overridden);
            }
        }
        if let Some(base) = archilore_skills::builtin_job(self.id()) {
            return (base.body, false);
        }
        (self.fallback_instruction().to_string(), false)
    }
}

const READ_TOOLS: [&str; 8] = [
    "get_lore",
    "search_lore",
    "read_chapter",
    "search_manuscript",
    "get_state",
    "get_outline",
    "use_skill",
    "read_skill_file",
];

const DRAFT_TOOLS: [&str; 13] = [
    READ_TOOLS[0],
    READ_TOOLS[1],
    READ_TOOLS[2],
    READ_TOOLS[3],
    READ_TOOLS[4],
    READ_TOOLS[5],
    READ_TOOLS[6],
    READ_TOOLS[7],
    "propose_character",
    "propose_location",
    "propose_entry",
    "propose_thread",
    "propose_state_change",
];

const PLAN_TOOLS: [&str; 17] = [
    READ_TOOLS[0],
    READ_TOOLS[1],
    READ_TOOLS[2],
    READ_TOOLS[3],
    READ_TOOLS[4],
    READ_TOOLS[5],
    READ_TOOLS[6],
    READ_TOOLS[7],
    "propose_outline_change",
    "propose_beats",
    "propose_premise",
    "propose_thread_touch",
    "delete_outline_node",
    "propose_thread",
    "propose_character",
    "propose_location",
    "propose_entry",
];

const CHECK_TOOLS: [&str; 9] = [
    READ_TOOLS[0],
    READ_TOOLS[1],
    READ_TOOLS[2],
    READ_TOOLS[3],
    READ_TOOLS[4],
    READ_TOOLS[5],
    READ_TOOLS[6],
    READ_TOOLS[7],
    "audit_lore",
];

const NO_TOOLS: [&str; 0] = [];

struct ChatJob;
struct DraftJob;
struct RewriteJob;
struct PlanJob;
struct ExpandJob;
struct BrainstormJob;
struct AskJob;
struct CheckJob;
struct ReadJob;
struct DistillJob;
struct ReconcileJob;

impl Job for ChatJob {
    fn id(&self) -> &'static str {
        "chat"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 1500,
            wants_background: true,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        None
    }
    fn max_turns(&self) -> usize {
        8
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::Chat
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        4096
    }
    fn fallback_instruction(&self) -> &'static str {
        "回应作者本轮的话。要正文就只写正文；要建议就简洁列出；要设定就先用工具出提议。"
    }
}

impl Job for DraftJob {
    fn id(&self) -> &'static str {
        "draft"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 3000,
            wants_background: false,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&DRAFT_TOOLS)
    }
    fn max_turns(&self) -> usize {
        3
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::ProseDraft
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        8192
    }
    fn fallback_instruction(&self) -> &'static str {
        "从光标处接着写正文。不复述前文，不加标题和解释；遵守人称与文风；朝本章梗概和下一章的方向推进，写到一个自然的停顿处。"
    }
}

impl Job for RewriteJob {
    fn id(&self) -> &'static str {
        "rewrite"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 1200,
            wants_background: false,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&READ_TOOLS[6..])
    }
    fn max_turns(&self) -> usize {
        2
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::Rewrite
    }
    fn output_want(&self, selection_tokens: usize) -> usize {
        (selection_tokens * 3 / 2).max(1024)
    }
    fn fallback_instruction(&self) -> &'static str {
        "改写【选段】。只返回改写后的段落；保留其中的事实、人称和说话人物的语气；不改选段以外的文字。"
    }
}

impl Job for PlanJob {
    fn id(&self) -> &'static str {
        "plan"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 600,
            wants_background: true,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&PLAN_TOOLS)
    }
    fn max_turns(&self) -> usize {
        4
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::Proposals
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        4096
    }
    fn fallback_instruction(&self) -> &'static str {
        "帮作者规划卷纲、细纲或场景。先给出可选方案；要改大纲时，等作者明确要求再用大纲工具。"
    }
}

impl Job for ExpandJob {
    fn id(&self) -> &'static str {
        "expand"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: false,
            prose_before: 600,
            wants_background: true,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&PLAN_TOOLS)
    }
    fn max_turns(&self) -> usize {
        4
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::Proposals
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        4096
    }
    fn fallback_instruction(&self) -> &'static str {
        "沿着作者的大纲往下补一层：全书梗概补卷纲、卷纲补章纲、章纲补节拍。发现缺口先列出问题，不直接写正文。"
    }
}

impl Job for BrainstormJob {
    fn id(&self) -> &'static str {
        "brainstorm"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 600,
            wants_background: true,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&DRAFT_TOOLS)
    }
    fn max_turns(&self) -> usize {
        4
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::Chat
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        4096
    }
    fn fallback_instruction(&self) -> &'static str {
        "和作者一起构思，给出几个不同方向并说明各自的代价；新人物和地点用提议工具给出。"
    }
}

impl Job for AskJob {
    fn id(&self) -> &'static str {
        "ask"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 600,
            wants_background: true,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&READ_TOOLS)
    }
    fn max_turns(&self) -> usize {
        4
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Draft
    }
    fn output(&self) -> OutputContract {
        OutputContract::Chat
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        2048
    }
    fn fallback_instruction(&self) -> &'static str {
        "根据资料回答作者的问题，标明出处章节；资料里没有就直说没找到。"
    }
}

impl Job for CheckJob {
    fn id(&self) -> &'static str {
        "check"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: true,
            include_catalog: true,
            include_memory: true,
            include_cards: true,
            include_plan: true,
            include_prose: true,
            prose_before: 20000,
            wants_background: false,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&CHECK_TOOLS)
    }
    fn max_turns(&self) -> usize {
        4
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Check
    }
    fn output(&self) -> OutputContract {
        OutputContract::Findings
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        4096
    }
    fn fallback_instruction(&self) -> &'static str {
        "核对正文与设定是否矛盾，列出疑点并引用原句；不要改写正文。"
    }
}

impl Job for ReadJob {
    fn id(&self) -> &'static str {
        "read"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: false,
            include_catalog: false,
            include_memory: true,
            include_cards: false,
            include_plan: false,
            include_prose: true,
            prose_before: 20000,
            wants_background: false,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&NO_TOOLS)
    }
    fn max_turns(&self) -> usize {
        1
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Check
    }
    fn output(&self) -> OutputContract {
        OutputContract::Findings
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        2048
    }
    fn fallback_instruction(&self) -> &'static str {
        "你是第一次读到这里的读者，只知道本章正文和前情摘要。列出看不懂、觉得拖和读完后的期待，不改写正文。"
    }
}

impl Job for DistillJob {
    fn id(&self) -> &'static str {
        "distill"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: false,
            include_catalog: false,
            include_memory: false,
            include_cards: true,
            include_plan: false,
            include_prose: true,
            prose_before: 20000,
            wants_background: false,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&NO_TOOLS)
    }
    fn max_turns(&self) -> usize {
        1
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Distill
    }
    fn output(&self) -> OutputContract {
        OutputContract::Json
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        2048
    }
    fn fallback_instruction(&self) -> &'static str {
        "整理本章摘要、状态变化、线索推进与新称呼。"
    }
}

impl Job for ReconcileJob {
    fn id(&self) -> &'static str {
        "reconcile"
    }
    fn recipe(&self) -> Recipe {
        Recipe {
            include_book: false,
            include_catalog: false,
            include_memory: false,
            include_cards: false,
            include_plan: true,
            include_prose: false,
            prose_before: 0,
            wants_background: false,
        }
    }
    fn tool_policy(&self) -> Option<&'static [&'static str]> {
        Some(&NO_TOOLS)
    }
    fn max_turns(&self) -> usize {
        1
    }
    fn model_slot(&self) -> ModelSlot {
        ModelSlot::Distill
    }
    fn output(&self) -> OutputContract {
        OutputContract::Json
    }
    fn output_want(&self, _selection_tokens: usize) -> usize {
        2048
    }
    fn fallback_instruction(&self) -> &'static str {
        "把本章大纲与整理结果对照，列出已写节拍、未写节拍与写偏之处。"
    }
}

static CHAT_JOB: ChatJob = ChatJob;
static DRAFT_JOB: DraftJob = DraftJob;
static REWRITE_JOB: RewriteJob = RewriteJob;
static PLAN_JOB: PlanJob = PlanJob;
static EXPAND_JOB: ExpandJob = ExpandJob;
static BRAINSTORM_JOB: BrainstormJob = BrainstormJob;
static ASK_JOB: AskJob = AskJob;
static CHECK_JOB: CheckJob = CheckJob;
static READ_JOB: ReadJob = ReadJob;
static DISTILL_JOB: DistillJob = DistillJob;
static RECONCILE_JOB: ReconcileJob = ReconcileJob;

/// What the author asked for. Delegates all behavior to the corresponding `Job`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Free conversation in the panel (default).
    Chat,
    /// Continue the prose at the cursor.
    Draft,
    /// Rewrite the selected passage.
    Rewrite,
    Plan,
    /// Expand one level down along the outline (PLAN_TO_PROSE.md §6.1).
    Expand,
    Brainstorm,
    Ask,
    Check,
    /// Reader-perspective preview read without lore or outline.
    Read,
    Distill,
    Reconcile,
}

pub fn job_for(mode: Mode) -> &'static dyn Job {
    match mode {
        Mode::Chat => &CHAT_JOB,
        Mode::Draft => &DRAFT_JOB,
        Mode::Rewrite => &REWRITE_JOB,
        Mode::Plan => &PLAN_JOB,
        Mode::Expand => &EXPAND_JOB,
        Mode::Brainstorm => &BRAINSTORM_JOB,
        Mode::Ask => &ASK_JOB,
        Mode::Check => &CHECK_JOB,
        Mode::Read => &READ_JOB,
        Mode::Distill => &DISTILL_JOB,
        Mode::Reconcile => &RECONCILE_JOB,
    }
}

impl Mode {
    pub fn parse(value: Option<&str>, has_selection: bool) -> Self {
        match value {
            Some("draft") => Mode::Draft,
            Some("rewrite") => Mode::Rewrite,
            Some("plan") => Mode::Plan,
            Some("expand") => Mode::Expand,
            Some("brainstorm") => Mode::Brainstorm,
            Some("ask") => Mode::Ask,
            Some("check") => Mode::Check,
            Some("read") => Mode::Read,
            Some("distill") => Mode::Distill,
            Some("reconcile") => Mode::Reconcile,
            Some("chat") => Mode::Chat,
            _ if has_selection => Mode::Rewrite,
            _ => Mode::Chat,
        }
    }

    pub fn job(self) -> &'static dyn Job {
        job_for(self)
    }

    pub fn as_str(self) -> &'static str {
        self.job().id()
    }

    pub fn instruction(self, data_root: Option<&Path>, scope_key: Option<&str>) -> (String, bool) {
        self.job().instruction(data_root, scope_key)
    }

    pub fn max_turns(self) -> usize {
        self.job().max_turns()
    }

    pub fn tool_policy(self) -> Option<&'static [&'static str]> {
        self.job().tool_policy()
    }

    pub fn model_slot(self) -> ModelSlot {
        self.job().model_slot()
    }

    pub fn output_want(self, selection_tokens: usize) -> usize {
        self.job().output_want(selection_tokens)
    }

    pub(crate) fn wants_background(self) -> bool {
        self.job().recipe().wants_background
    }

    pub(crate) fn prose_before(self) -> usize {
        self.job().recipe().prose_before
    }
}

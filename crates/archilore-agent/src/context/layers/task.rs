//! T: task instruction (from built-in or overridden SKILL.md), draft tail,
//! selection, and the author's words this turn. Always last and never shortened.

use super::contract::contract;
use super::section;
use crate::context::budget::Budget;
use crate::context::packet::PacketInput;
use std::path::Path;

pub(crate) fn task(
    input: &PacketInput<'_>,
    data_root: Option<&Path>,
    scope_key: Option<&str>,
) -> (String, bool) {
    let (instruction, overridden) = input.mode.instruction(data_root, scope_key);
    let mut parts = vec![section("本轮任务", &instruction)];
    if let Some(tail) = input.draft_tail {
        parts.push(section("已写草稿（末尾）", tail));
        parts.push("接着这段草稿往下写，不重复已有的句子，不解释续写。".into());
    }
    if let Some(selection) = input.selection.filter(|s| !s.trim().is_empty()) {
        parts.push(section("选段", selection));
    }
    if !input.request.trim().is_empty() {
        parts.push(section("作者的话", input.request.trim()));
    }
    (parts.join("\n\n"), overridden)
}

/// Tokens the packet needs no matter the level: the contract and the task.
pub(crate) fn mandatory_tokens(
    input: &PacketInput<'_>,
    budget: &Budget,
    data_root: Option<&Path>,
    scope_key: Option<&str>,
) -> usize {
    let (task_text, _) = task(input, data_root, scope_key);
    budget.tokens(&contract(input.tools)) + budget.tokens(&task_text)
}

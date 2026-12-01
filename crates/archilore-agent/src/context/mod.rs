//! The context packet: what one co-writing turn sends to the model.
//!
//! Layers run from stable to volatile so vendors can cache the prefix
//! (docs/specs/AI_DESIGN.md §4):
//! system = S0 contract, S1 book, D catalog, M0 memory;
//! history = C (real messages, folded in blocks);
//! final user message = K cards, P manuscript window, T this turn's task.
//!
//! When the budget is short the packet drops whole levels (§6.1) instead of
//! trimming text a little each turn, which would change the prefix every time.

mod assemble;
mod budget;
mod layers;
mod packet;
mod render;
mod select;
mod sources;

pub use budget::{blend_ratio as budget_blend, one_shot_input, plan_budget, Budget, Tier};
pub use packet::{
    build_packet, build_reference_packet, Cursor, Mode, Packet, PacketError, PacketInput,
    ProseFallback, MAX_LEVEL,
};

/// Local token estimate: ASCII about four characters a token, other
/// characters one each. Vendors differ; `Budget::ratio` corrects it.
pub fn estimate_tokens(text: &str) -> usize {
    let ascii = text.chars().filter(char::is_ascii).count();
    text.chars().count() - ascii + ascii.div_ceil(4)
}

/// The head of `text` that fits `budget` estimated tokens.
pub(crate) fn fit(text: &str, budget: usize) -> String {
    let mut used = 0usize;
    text.chars()
        .take_while(|ch| {
            used += if ch.is_ascii() { 1 } else { 4 };
            used <= budget * 4
        })
        .collect()
}

/// The tail of `text` that fits `budget` estimated tokens.
pub(crate) fn fit_latest(text: &str, budget: usize) -> String {
    let reversed: String = text.chars().rev().collect();
    fit(&reversed, budget).chars().rev().collect()
}

/// The first `limit` characters, with an ellipsis when cut.
pub(crate) fn clip(text: &str, limit: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= limit {
        return text.to_string();
    }
    let mut out: String = text.chars().take(limit).collect();
    out.push('…');
    out
}

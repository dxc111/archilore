//! Unified execution paths for conversational turns, one-shot tasks, and
//! background queues (PLAN_TO_PROSE.md §5.2).

pub mod oneshot;
pub mod queue;

pub use crate::turn::{abort_turn, pause_all_turns, run_turn, TurnRequest};

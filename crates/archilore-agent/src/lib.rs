mod authoring;
mod check;
mod chunked;
mod context;
mod distill;
mod jobs;
mod memory;
mod naming_words;
pub mod runner;
mod style;
mod turn;

pub use authoring::{authoring, generate_once, parse_model_json, ModelConfig};
pub use check::check_chapter;
pub use chunked::segments;
pub use context::{
    build_packet, estimate_tokens, plan_budget, Budget, Cursor, Mode, Packet, PacketError,
    PacketInput, ProseFallback, Tier, MAX_LEVEL,
};
pub use distill::{backfill, backfill_estimate, distill_chapter, DistillOptions};
pub use jobs::{job_for, Job, ModelSlot, OutputContract, Recipe};
pub use memory::metabolize_session;
pub use turn::{abort_turn, pause_all_turns, run_turn, TurnRequest};

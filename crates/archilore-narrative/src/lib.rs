//! Narrative services: co-writing tools, proposals, pacing and de-AI checks.

mod deai;
mod pacing;
mod proposals;
mod tools;

pub use deai::{lint_de_ai, rewrite_de_ai};
pub use pacing::evaluate_chapter;
pub use proposals::{character_proposal, location_proposal};
pub use tools::{audit_lore, audit_setting, cowrite_tools, ToolOptions, COWRITE_TOOLS};

use thiserror::Error;

#[derive(Debug, Error)]
pub enum NarrativeError {
    #[error("{0}")]
    Message(String),
}

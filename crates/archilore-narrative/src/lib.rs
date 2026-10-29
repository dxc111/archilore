//! Deferred narrative tools (Codex-style exposure).
//! Names are registered at process start; tool bodies are built on first use.

mod deai;
mod pacing;
mod proposals;
mod tools;

pub use deai::{lint_de_ai, rewrite_de_ai};
pub use pacing::evaluate_chapter;
pub use proposals::{character_proposal, location_proposal};
pub use tools::{audit_lore, audit_setting, cowrite_tools, COWRITE_TOOLS};

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Error)]
pub enum NarrativeError {
    #[error("{0}")]
    Message(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Exposure {
    /// Available in the initial model-visible tool list (future agent slice).
    Direct,
    /// Registered by name only; constructed on first call.
    Deferred,
}

pub trait NarrativeTool: Send + Sync {
    fn name(&self) -> &'static str;
    fn exposure(&self) -> Exposure;
}

struct DeferredEntry {
    exposure: Exposure,
    factory: Box<dyn Fn() -> Box<dyn NarrativeTool> + Send + Sync>,
    instance: Option<Box<dyn NarrativeTool>>,
}

struct Registry {
    tools: HashMap<&'static str, DeferredEntry>,
}

static REGISTRY: OnceLock<Mutex<Registry>> = OnceLock::new();

fn registry() -> &'static Mutex<Registry> {
    REGISTRY.get_or_init(|| {
        let mut tools = HashMap::new();
        register(&mut tools, "propose_character", Exposure::Deferred, || {
            Box::new(ProposeCharacterTool)
        });
        register(&mut tools, "audit_lore", Exposure::Deferred, || {
            Box::new(AuditLoreTool)
        });
        register(&mut tools, "evaluate_pacing", Exposure::Deferred, || {
            Box::new(EvaluatePacingTool)
        });
        register(&mut tools, "clean_de_ai", Exposure::Deferred, || {
            Box::new(CleanDeAiTool)
        });
        Mutex::new(Registry { tools })
    })
}

fn register(
    tools: &mut HashMap<&'static str, DeferredEntry>,
    name: &'static str,
    exposure: Exposure,
    factory: impl Fn() -> Box<dyn NarrativeTool> + Send + Sync + 'static,
) {
    tools.insert(
        name,
        DeferredEntry {
            exposure,
            factory: Box::new(factory),
            instance: None,
        },
    );
}

/// Ensure the named tool exists. Deferred tools are constructed here, not at startup.
pub fn ensure_tool(name: &str) -> Result<(), NarrativeError> {
    let mut reg = registry()
        .lock()
        .map_err(|_| NarrativeError::Message("registry lock poisoned".into()))?;
    let entry = reg
        .tools
        .get_mut(name)
        .ok_or_else(|| NarrativeError::Message(format!("unknown tool: {name}")))?;
    if entry.instance.is_none() {
        entry.instance = Some((entry.factory)());
    }
    Ok(())
}

pub fn is_constructed(name: &str) -> bool {
    registry()
        .lock()
        .ok()
        .and_then(|reg| reg.tools.get(name).map(|e| e.instance.is_some()))
        .unwrap_or(false)
}

pub fn deferred_names() -> Vec<&'static str> {
    registry()
        .lock()
        .map(|reg| {
            reg.tools
                .iter()
                .filter(|(_, e)| e.exposure == Exposure::Deferred)
                .map(|(n, _)| *n)
                .collect()
        })
        .unwrap_or_default()
}

// ---- Tool stubs (bodies expand in later slices; propose never writes DB) ----

struct ProposeCharacterTool;
impl NarrativeTool for ProposeCharacterTool {
    fn name(&self) -> &'static str {
        "propose_character"
    }
    fn exposure(&self) -> Exposure {
        Exposure::Deferred
    }
}

struct AuditLoreTool;
impl NarrativeTool for AuditLoreTool {
    fn name(&self) -> &'static str {
        "audit_lore"
    }
    fn exposure(&self) -> Exposure {
        Exposure::Deferred
    }
}

struct EvaluatePacingTool;
impl NarrativeTool for EvaluatePacingTool {
    fn name(&self) -> &'static str {
        "evaluate_pacing"
    }
    fn exposure(&self) -> Exposure {
        Exposure::Deferred
    }
}

struct CleanDeAiTool;
impl NarrativeTool for CleanDeAiTool {
    fn name(&self) -> &'static str {
        "clean_de_ai"
    }
    fn exposure(&self) -> Exposure {
        Exposure::Deferred
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterProposal {
    pub proposal_id: String,
    pub name: String,
    pub aliases: Vec<String>,
    pub summary: String,
    pub visual_anchor: String,
    /// Always false until the author accepts the card in the UI.
    pub persisted: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProposeCharacterInput {
    pub project_id: String,
    pub name: String,
    pub summary: Option<String>,
    pub visual_anchor: Option<String>,
}

/// Build a proposal card payload. Does **not** INSERT into the library.
pub fn propose_character(
    input: ProposeCharacterInput,
) -> Result<CharacterProposal, NarrativeError> {
    ensure_tool("propose_character")?;
    Ok(CharacterProposal {
        proposal_id: Uuid::new_v4().to_string(),
        name: input.name,
        aliases: Vec::new(),
        summary: input.summary.unwrap_or_default(),
        visual_anchor: input.visual_anchor.unwrap_or_default(),
        persisted: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deferred_until_first_use() {
        assert!(!is_constructed("propose_character"));
        let proposal = propose_character(ProposeCharacterInput {
            project_id: "p1".into(),
            name: "林霜".into(),
            summary: Some("港城调查员".into()),
            visual_anchor: None,
        })
        .unwrap();
        assert!(!proposal.persisted);
        assert!(is_constructed("propose_character"));
        assert!(!is_constructed("audit_lore"));
    }
}

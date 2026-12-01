//! One-shot execution: builds a context packet for a single job and executes
//! one model call (text or JSON).

use crate::context::{
    build_packet, plan_budget, Mode, Packet, PacketInput, Tier,
};
use archilore_library::Library;
use archilore_models::{model_caps, ModelConfig};
use serde_json::Value;

pub struct OneShotRequest<'a> {
    pub project_id: &'a str,
    pub node_id: Option<&'a str>,
    pub mode: Mode,
    pub prompt: &'a str,
    pub selection: Option<&'a str>,
    pub attached: &'a [String],
}

pub fn build_oneshot_packet(
    library: &Library,
    req: &OneShotRequest<'_>,
    config: &ModelConfig,
) -> Result<Packet, String> {
    let caps = model_caps(&config.provider, &config.model, None);
    let sel_tokens = req
        .selection
        .map(crate::context::estimate_tokens)
        .unwrap_or(0);
    let budget = plan_budget(
        caps,
        Tier::Standard,
        req.mode.output_want(sel_tokens),
        None,
        0,
    );
    build_packet(
        library,
        &PacketInput {
            project_id: req.project_id,
            node_id: req.node_id,
            mode: req.mode,
            history: &[],
            request: req.prompt,
            selection: req.selection,
            cursor: None,
            fallback: None,
            attached: req.attached,
            draft_tail: None,
            tools: false,
            session_skills: &[],
        },
        &budget,
        0,
    )
    .map_err(|e| e.to_string())
}

pub async fn complete_text(
    library: &Library,
    req: &OneShotRequest<'_>,
    config: &ModelConfig,
) -> Result<(String, Packet), String> {
    let packet = build_oneshot_packet(library, req, config)?;
    let output = config.complete(&packet.system, &packet.final_user).await?;
    Ok((output, packet))
}

pub async fn complete_json(
    library: &Library,
    req: &OneShotRequest<'_>,
    config: &ModelConfig,
) -> Result<(Value, Packet), String> {
    let packet = build_oneshot_packet(library, req, config)?;
    let output = config.json(&packet.system, &packet.final_user).await?;
    Ok((output, packet))
}

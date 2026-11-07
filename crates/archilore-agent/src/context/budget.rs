//! How many tokens a turn may send, from the model's window and the tier.

use super::estimate_tokens;
use archilore_models::ModelCaps;
use serde::Serialize;

/// The author's budget tier (设置：节省 / 标准 / 充分).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Tier {
    Lean,
    Standard,
    Full,
}

impl Tier {
    pub fn from_setting(value: &serde_json::Value) -> Self {
        match value.as_str() {
            Some("lean") => Tier::Lean,
            Some("full") => Tier::Full,
            _ => Tier::Standard,
        }
    }

    fn cap(self) -> Option<usize> {
        match self {
            Tier::Lean => Some(16_384),
            Tier::Standard => Some(49_152),
            Tier::Full => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Budget {
    pub window: usize,
    pub output: usize,
    /// Tokens the packet itself may use, after tools and the safety margin.
    pub input: usize,
    /// Vendor tokens per locally estimated token.
    pub ratio: f64,
    pub tier: Tier,
}

impl Budget {
    /// Estimated vendor tokens for `text`.
    pub fn tokens(&self, text: &str) -> usize {
        (estimate_tokens(text) as f64 * self.ratio).ceil() as usize
    }

    /// The same budget with a smaller input, e.g. after the vendor reported a
    /// lower limit than we assumed.
    pub fn with_input(mut self, input: usize) -> Self {
        self.input = input;
        self
    }
}

/// Plan the turn: output first (by mode), then the input that remains,
/// capped by the tier, minus a 10% margin, the tool definitions and a
/// fixed request overhead.
pub fn plan_budget(
    caps: ModelCaps,
    tier: Tier,
    output_want: usize,
    ratio: Option<f64>,
    tool_tokens: usize,
) -> Budget {
    let output = output_want
        .min(caps.max_output)
        .min(caps.window / 3)
        .max(256);
    let raw = caps.window.saturating_sub(output);
    let capped = tier.cap().map_or(raw, |cap| raw.min(cap));
    let ratio = ratio
        .filter(|r| r.is_finite())
        .unwrap_or(1.0)
        .clamp(0.3, 2.5);
    let input = (capped * 9 / 10).saturating_sub(tool_tokens + 256);
    Budget {
        window: caps.window,
        output,
        input,
        ratio,
        tier,
    }
}

/// Input tokens for a one-shot call (summaries, checks, drafts), using the
/// window the author set or the app learned for this model.
pub fn one_shot_input(data_root: &std::path::Path, provider: &str, model: &str) -> usize {
    let profile =
        archilore_secrets::get_model_profile(data_root, provider, model).unwrap_or_default();
    let caps = archilore_models::model_caps(provider, model, profile.context_window);
    let output = (caps.window / 4).clamp(1024, 4096).min(caps.max_output);
    (caps.window.saturating_sub(output) * 9 / 10).min(49_152)
}

/// Blend a newly observed vendor/estimate ratio into the stored one.
pub fn blend_ratio(previous: Option<f64>, observed: f64) -> f64 {
    let observed = observed.clamp(0.3, 2.5);
    match previous {
        Some(old) if old.is_finite() => (old * 0.7 + observed * 0.3).clamp(0.3, 2.5),
        _ => observed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn caps(window: usize) -> ModelCaps {
        ModelCaps {
            window,
            max_output: 8192,
            known: true,
        }
    }

    #[test]
    fn tiers_cap_large_windows_and_small_windows_keep_room_for_output() {
        let big = plan_budget(caps(1_000_000), Tier::Standard, 4096, None, 1000);
        assert!(big.input <= 49_152);
        let full = plan_budget(caps(1_000_000), Tier::Full, 4096, None, 1000);
        assert!(full.input > 800_000);
        let small = plan_budget(caps(8192), Tier::Full, 8192, None, 1000);
        assert!(small.output <= 8192 / 3);
        assert!(small.input + small.output + 1000 < 8192);
    }

    #[test]
    fn ratio_is_bounded_and_blended() {
        assert_eq!(blend_ratio(None, 0.8), 0.8);
        let blended = blend_ratio(Some(1.0), 0.5);
        assert!(blended > 0.5 && blended < 1.0);
        assert_eq!(blend_ratio(None, 100.0), 2.5);
    }
}

//! Split text that is larger than one request into paragraph segments with
//! a little overlap, so every part is read whole (AI_DESIGN.md §6.5).

use crate::context::estimate_tokens;

/// Segments of at most `budget` estimated tokens. Paragraphs are never cut
/// unless a single paragraph is larger than the budget; the last paragraph
/// of a segment opens the next one.
pub fn segments(text: &str, budget: usize) -> Vec<String> {
    group_segments(text, budget, true)
}

/// Non-overlapping segments of at most `budget` estimated tokens, used when
/// every paragraph must be rewritten exactly once without boundary duplication.
pub fn segments_no_overlap(text: &str, budget: usize) -> Vec<String> {
    group_segments(text, budget, false)
}

fn group_segments(text: &str, budget: usize, overlap: bool) -> Vec<String> {
    let budget = budget.max(200);
    if estimate_tokens(text) <= budget {
        return vec![text.to_string()];
    }
    let mut pieces: Vec<String> = Vec::new();
    for para in text.split("\n\n").map(str::trim).filter(|p| !p.is_empty()) {
        if estimate_tokens(para) <= budget {
            pieces.push(para.to_string());
            continue;
        }
        // One huge paragraph: cut by sentences, then by characters.
        let mut current = String::new();
        for ch in para.chars() {
            current.push(ch);
            let end = matches!(ch, '。' | '！' | '？' | '…' | '\n');
            if (end && estimate_tokens(&current) >= budget / 2)
                || estimate_tokens(&current) >= budget
            {
                pieces.push(std::mem::take(&mut current));
            }
        }
        if !current.is_empty() {
            pieces.push(current);
        }
    }
    let mut out: Vec<String> = Vec::new();
    let mut current: Vec<String> = Vec::new();
    let mut used = 0;
    for piece in pieces {
        let cost = estimate_tokens(&piece) + 1;
        if used + cost > budget && !current.is_empty() {
            let carried = overlap.then(|| current.last().cloned()).flatten();
            out.push(current.join("\n\n"));
            current = carried
                .into_iter()
                .filter(|o| estimate_tokens(o) < budget / 4)
                .collect();
            used = current.iter().map(|p| estimate_tokens(p) + 1).sum();
        }
        used += cost;
        current.push(piece);
    }
    if !current.is_empty() {
        out.push(current.join("\n\n"));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_paragraph_lands_in_a_segment_with_overlap() {
        let paras: Vec<String> = (0..40)
            .map(|i| format!("第{i}段。{}", "雨".repeat(80)))
            .collect();
        let text = paras.join("\n\n");
        let parts = segments(&text, 500);
        assert!(parts.len() > 1);
        for p in &parts {
            assert!(estimate_tokens(p) <= 500 + 100);
        }
        for para in &paras {
            assert!(
                parts.iter().any(|s| s.contains(para.as_str())),
                "lost {para}"
            );
        }
        let first_last = parts[0].split("\n\n").last().unwrap();
        assert!(
            parts[1].starts_with(first_last),
            "segments overlap by a paragraph"
        );
        assert_eq!(segments("短文。", 500), vec!["短文。".to_string()]);
    }
}

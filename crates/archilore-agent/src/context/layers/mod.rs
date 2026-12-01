//! Context packet layers (contract, book, catalog, memory, conversation,
//! cards, window, task). Each layer handles its own selection, rendering,
//! degradation, and provenance reporting.

pub(crate) mod book;
pub(crate) mod cards;
pub(crate) mod catalog;
pub(crate) mod contract;
pub(crate) mod conversation;
pub(crate) mod memory;
pub(crate) mod plan;
pub(crate) mod task;
pub(crate) mod window;

use super::budget::Budget;
use super::render::Detail;
use serde::Serialize;

#[derive(Serialize, Default)]
pub(crate) struct Item {
    pub(crate) kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) id: Option<String>,
    pub(crate) label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) reason: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Layer {
    pub(crate) layer: &'static str,
    pub(crate) included: Vec<Item>,
    pub(crate) omitted: Vec<Item>,
    pub(crate) estimated_tokens: usize,
}

impl Layer {
    pub(crate) fn new(layer: &'static str) -> Self {
        Layer {
            layer,
            included: Vec::new(),
            omitted: Vec::new(),
            estimated_tokens: 0,
        }
    }

    pub(crate) fn take(&mut self, kind: &'static str, id: Option<&str>, label: impl Into<String>) {
        self.included.push(Item {
            kind,
            id: id.map(str::to_string),
            label: label.into(),
            reason: None,
        });
    }

    pub(crate) fn drop(
        &mut self,
        kind: &'static str,
        id: Option<&str>,
        label: impl Into<String>,
        why: &str,
    ) {
        self.omitted.push(Item {
            kind,
            id: id.map(str::to_string),
            label: label.into(),
            reason: Some(why.into()),
        });
    }
}

pub(crate) struct Report {
    pub(crate) layers: Vec<Layer>,
    pub(crate) omissions: Vec<String>,
    /// Rules or present cast had to be left out at this level.
    pub(crate) protected_loss: bool,
}

impl Report {
    pub(crate) fn note(&mut self, text: impl Into<String>) {
        let text = text.into();
        if !self.omissions.contains(&text) {
            self.omissions.push(text);
        }
    }
}

pub(crate) fn scratch() -> Report {
    Report {
        layers: Vec::new(),
        omissions: Vec::new(),
        protected_loss: false,
    }
}

/// Add `items` in order while they fit `cap`; returns what was kept and which
/// indices were left out. Each item is whole or absent.
pub(crate) fn fill(budget: &Budget, cap: usize, items: Vec<String>) -> (Vec<String>, Vec<usize>) {
    let mut used = 0;
    let mut kept = Vec::new();
    let mut left = Vec::new();
    for (i, item) in items.into_iter().enumerate() {
        let cost = budget.tokens(&item) + 1;
        if used + cost <= cap {
            used += cost;
            kept.push(item);
        } else {
            left.push(i);
        }
    }
    (kept, left)
}

pub(crate) fn section(title: &str, body: &str) -> String {
    format!("【{title}】\n{body}")
}

pub(crate) fn detail_at(level: u8) -> Detail {
    match level {
        0..=2 => Detail::Full,
        3 => Detail::Reduced,
        _ => Detail::Line,
    }
}

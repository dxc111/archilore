# GLOSSARY.md — Archilore Domain & Harness Language

Shared ubiquitous language across Rust crates (`crates/*`), Tauri commands (`src-tauri/`), React stores (`src/renderer/`), and specifications.

## 1. Authoring Domain Terms

| Term (EN / 中文 UI) | Code Identifier | Definition | Avoid |
| --- | --- | --- | --- |
| **Book / 书（作品）** | `Project` | Primary unit an author opens, writes, and exports (`outline_nodes`, manuscript blocks, lore, threads, chat sessions). | workspace, repo |
| **Series / 系列** | `Series` | Optional group of books sharing series-scoped lore (`scope = "series"`) and series writing style while keeping narrative POV per-book. Standalone books have `series_id = NULL`. | universe, IP matrix, default universe |
| **Rule / 规则** | `Axiom` | Inviolable world or location rule assembled into the L0/L1 system prompt and checked during consistency audits. | law, invariant |
| **Lore / 设定** | `Character`, `Location`, `LoreEntry` | Structured story bible records (characters, locations, factions, items, terminology) scoped to `project` or `series`. | asset, entity |
| **State / 状态** | `LoreState` | Chapter-indexed state transition (`as_of` chapter) tracking how a character, item, or location evolves over story time. | timeline snapshot |
| **Thread / 线索** | `Thread` | Planted foreshadowing, subplot, or unresolved mystery tracked with chapter breadcrumbs and resolution status. | hook |
| **Beat / 节拍** | `Beat` | Ordered scene-level narrative step inside a chapter bridging high-level outline planning (`PlanPage`) to manuscript drafting. | sub-node |
| **Chapter Snapshot / 章节快照** | `Snapshot` | Point-in-time manuscript checkpoint supporting diff inspection and non-destructive chapter restore. | backup file |

## 2. Agent Harness Terms

| Term | Code Location | Definition |
| --- | --- | --- |
| **Cache-Stable System Prefix (`L0–L3`)** | `crates/archilore-agent/src/context/layers/` | Deterministic system prompt prefix ordered as `System Contract` → `Book Style/POV/Rules` → `Lore Catalog` → `Rolling Story Memory`, budgeted independently of turn input so provider prompt caches stay byte-identical across `Draft`, `Check`, and `Plan` turns. |
| **Tiered Budget Degradation (`L0–L5`)** | `crates/archilore-agent/src/context/assemble.rs` | Whole-tier context shedding policy when token/char budgets tighten; never silently truncates the author's active prompt, selected passage, or continuation tail, and records every reduction in `TurnProvenance`. |
| **Proposal Pattern (HITL)** | `crates/archilore-narrative/src/tools.rs`, `proposals.rs` | Two-layer entity disambiguation + interactive `ProposalInbox` approval card required before any AI-suggested character, location, lore entry, state change, thread, or outline edit touches SQLite. |
| **Turn Read Budget (`read_budget_chars`)** | `crates/archilore-narrative/src/tools.rs` | Shared per-turn character quota across the 8 read-only retrieval tools (`get_lore`, `search_lore`, `read_chapter`, `search_manuscript`, `get_state`, `get_outline`, `use_skill`, `read_skill_file`) preventing tool-output context blowups. |
| **Source-Hashed Memory Distillation** | `crates/archilore-agent/src/distill.rs` | Resumable background chapter/volume summarization keyed by manuscript SHA-256 hash; marks author-written summaries stale instead of overwriting them, and falls back to deterministic extractive markers offline. |
| **Declarative Skill Pack (`SKILL.md`)** | `crates/archilore-skills/` | Markdown-only authoring technique / job instruction pack (zero arbitrary script execution) layered below book rules and writing style. |

# ADR 0002: Cache-Stable `L0–L3` Context Assembly, `L0–L5` Tiered Degradation, and HITL Proposal Governance

- **Status**: Accepted (2026-11-07)
- **Context**: Long-form serial fiction (100k–1M+ CJK characters) breaks naive RAG and chat wrappers in three ways:
  1. Injecting dynamic turn retrieval into the system prompt invalidates LLM provider prompt caches on every keystroke or mode switch (`Draft` vs. `Check` vs. `Plan`).
  2. Naive token truncation silently chops off the tail of the author's active scene or style axioms, causing lore drift.
  3. Allowing an agent to `INSERT`/`UPDATE` characters, states, or outline nodes directly pollutes the story bible with hallucinated entities and pronoun misattributions.
- **Decision**:
  1. **Cache-Stable `L0–L3` Context Partitioning**: Place `System Contract` → `Book Style, POV & Axioms` → `Lore Catalog` → `Rolling Volume/Chapter Summaries` in the system prefix with independent per-layer budgets, keeping the system prefix **100% byte-identical** across authoring modes (`Draft`, `Check`, `Plan`). Place dynamic entity cards (matched via Aho-Corasick + 2-char CJK mention table), active manuscript window, and task instructions in the final turn message.
  2. **`L0–L5` Deterministic Tier Degradation**: When context exceeds model limits, shed whole lower-priority context tiers (`L0` full -> `L5` minimal) and auto-recover from provider context-length errors by recording the true ceiling and retrying one tier lower—never silently truncating the author's prompt or selected passage, while surfacing every reduction in `TurnProvenance`.
  3. **16-Tool Governance & Human-in-the-Loop Proposal Pattern**: Cap the 8 read-only tools with a shared per-turn `read_budget_chars` quota; prune irrelevant schemas by mode (e.g., inline rewrite exposes only 2 tools instead of 16); require all 7 mutating tools (`propose_character`, `propose_location`, `propose_entry`, `propose_thread`, `propose_state_change`, `propose_outline_change`, `delete_outline_node`) to run two-layer entity disambiguation and stage a reviewable Proposal Card rather than mutating SQLite directly.
- **Consequences**:
  - **Positive**: Verified **17/17 (100%)** deterministic scorecard pass in `agent_eval.rs` (`3.5s` offline run): `100%` byte-identical cross-mode cache prefix, `0` secret leaks across 4 error/trace paths, `~16 ms` incremental FTS5/CJK rename re-indexing, and zero unapproved story-bible mutations in live OpenAI Responses API (`store: false`) runs.
  - **Trade-offs**: Authors click once in `ProposalInbox` (or batch-accept a proposal group) to commit new lore/outline changes—an intentional UX trade-off favoring canon integrity over autonomous silent writes.

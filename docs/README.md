# Archilore Documentation Index

Authoritative architecture, product, and AI Agent Harness specifications for **Archilore (筑界)**.

## 1. Architecture & ADRs

- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — End-to-end Tauri 2 + React 19 + 8-Crate Rust service topology, IPC seam, persistence boundaries, and editing lifecycle.
- [`adr/0001-tauri-rust-single-writer-sqlite-and-atomic-blocks.md`](./adr/0001-tauri-rust-single-writer-sqlite-and-atomic-blocks.md) — ADR 0001: Single-engine Rust SQLite repository, atomic manuscript block files, OS keychain secret isolation, and zero DB locks across LLM network awaits.
- [`adr/0002-cache-stable-context-layers-and-hitl-proposal-governance.md`](./adr/0002-cache-stable-context-layers-and-hitl-proposal-governance.md) — ADR 0002: Cache-stable `L0–L3` context assembly, `L0–L5` whole-tier budget degradation, mode-scoped tool pruning, and Human-in-the-Loop Proposal governance.

## 2. AI Agent Harness & Product Specifications (`specs/`)

- [`specs/AI_DESIGN.md`](./specs/AI_DESIGN.md) — Complete specification of the co-writing Agent Harness: `L0–L3` context packet construction, relevance selection (Aho-Corasick / CJK 2-char index), `L0–L5` degradation, 16 narrative tools, resumable memory distillation, and evaluation contracts.
- [`specs/PLAN_TO_PROSE.md`](./specs/PLAN_TO_PROSE.md) — Premise → volume/chapter outline → scene beats → prose drafting workflow.
- [`specs/WRITING_LOOP.md`](./specs/WRITING_LOOP.md) — Daily serial writing loop, reader-pass feedback, and chapter state progression.
- [`specs/SECURITY.md`](./specs/SECURITY.md) — OS keychain BYOK credential storage, cloud payload provenance, redaction, and Tauri capability boundaries.
- [`PROJECT-SPEC.md`](./PROJECT-SPEC.md) — Product scope, target fiction workflows, and explicit non-goals.

## 3. Frontend, Build & Acceptance Guides

- [`PAGE-STRUCTURE.md`](./PAGE-STRUCTURE.md) — Three-pane studio layout, modal inventory, and Zustand store map.
- [`COMPONENT-GUIDELINES.md`](./COMPONENT-GUIDELINES.md) — UI hierarchy, Refactoring UI spacing/theme tokens, accessibility, and TypeScript rules.
- [`DEVELOPMENT.md`](./DEVELOPMENT.md) & [`DEPLOYMENT.md`](./DEPLOYMENT.md) — Local development setup, test suites, and macOS/Windows/Linux Tauri packaging.
- [`MIGRATION.md`](./MIGRATION.md) & [`MIGRATION-ACCEPTANCE.md`](./MIGRATION-ACCEPTANCE.md) — Tauri 2 + Rust service migration contracts and real-provider native verification evidence.

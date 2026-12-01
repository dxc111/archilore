# CLAUDE.md — Archilore Quick Reference

**Archilore (筑界)** is a local-first AI co-writing studio and Rust Agent Harness for long-form fiction (`Tauri 2` + `React 19 / TipTap` + `8-Crate Rust Workspace` on `Rig 0.45` + `SQLite FTS5`).

Read [`AGENTS.md`](./AGENTS.md) for the authoritative engineering charter and non-negotiable constraints, and [`GLOSSARY.md`](./GLOSSARY.md) for ubiquitous domain terminology.

## Mandatory Quality Gates (Run Before Every Commit)

```bash
# 1. TypeScript strict check (node + web tsconfigs)
pnpm run typecheck

# 2. Frontend & IPC contract test suite (87 tests across 15 suites)
pnpm test

# 3. Frontend production bundle
pnpm run build

# 4. Rust workspace tests (91 tests across 7 crates, incl. 7-dimension agent_eval)
cargo test --workspace

# 5. Standalone 7-dimension deterministic Agent Eval scorecard (~3.5s, zero live API calls)
cargo test -p archilore-agent --test agent_eval -- --nocapture
```

## Progressive-Disclosure Documentation Router

Open only the first document matching your task; follow links only when needed:

| Task Area | Primary Entrypoint | Deeper Context |
| --- | --- | --- |
| Engineering rules & UI/UX constraints | [`AGENTS.md`](./AGENTS.md) | [`DESIGN.md`](./DESIGN.md) |
| Ubiquitous domain terminology | [`GLOSSARY.md`](./GLOSSARY.md) | [`docs/PROJECT-SPEC.md`](./docs/PROJECT-SPEC.md) |
| System topology, persistence & IPC seam | [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | [`docs/adr/`](./docs/adr/) |
| L0–L3 context, L0–L5 budget degradation, tools & distillation | [`docs/specs/AI_DESIGN.md`](./docs/specs/AI_DESIGN.md) | `crates/archilore-agent/src/` |
| Plan-to-prose & daily writing loop | [`docs/specs/PLAN_TO_PROSE.md`](./docs/specs/PLAN_TO_PROSE.md) | [`docs/specs/WRITING_LOOP.md`](./docs/specs/WRITING_LOOP.md) |
| Keyring secrets, BYOK boundary & privacy | [`docs/specs/SECURITY.md`](./docs/specs/SECURITY.md) | `crates/archilore-secrets/` |
| React components, stores & modal map | [`docs/PAGE-STRUCTURE.md`](./docs/PAGE-STRUCTURE.md) | [`docs/COMPONENT-GUIDELINES.md`](./docs/COMPONENT-GUIDELINES.md) |

## Non-Negotiable Architectural Rules

1. **Brand Spelling**: Always write **`Archilore`** (capital `A`, lowercase `l`, one word) and **`筑界`**.
2. **Single-Engine SQLite in Rust**: Only `crates/archilore-library` opens SQLite (bound parameters only); chapter prose lives in atomic temp-swapped JSON block files (`crates/archilore-blocks`); API keys live exclusively in the OS keychain (`crates/archilore-secrets`). Never hold a DB lock across an LLM network `await`.
3. **Human-in-the-Loop Proposal Pattern**: Mutating narrative tools (`propose_*`, `delete_outline_node`) never write lore/outline rows directly—they disambiguate against book/series entities and emit structured Proposal Cards that commit atomically only upon author approval.
4. **Cache-Stable Context & Deterministic Degradation**: Keep system prefix layers (`Contract → Book Rules/Style → Lore Catalog → Story Memory`) independent of turn-level chatter so provider prompt-cache prefixes remain byte-identical across modes; degrade by whole tiers (`L0–L5`) rather than silently truncating author prompts or manuscript selections.

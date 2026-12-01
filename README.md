# Archilore — 筑界

[![CI](https://github.com/dxc111/archilore/actions/workflows/ci.yml/badge.svg)](https://github.com/dxc111/archilore/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Tauri 2](https://img.shields.io/badge/Desktop-Tauri_2-24c8db?logo=tauri)](./src-tauri/)
[![Rust](https://img.shields.io/badge/Rust-8--Crate_Workspace-dea584?logo=rust)](./Cargo.toml)
[![React 19](https://img.shields.io/badge/UI-React_19_%2B_TipTap-61dafb?logo=react)](./package.json)

**English** | [简体中文](./README.zh-CN.md)

> **Local-first AI co-writing studio and Rust Agent Harness for long-form serial fiction.**

**Archilore (筑界)** is a native desktop creative studio (**Tauri 2 + React 19 + TipTap + 8-Crate Rust Workspace**) engineered to solve the core failure modes of AI-assisted long-form narrative writing: **lore drift across hundreds of chapters, prompt-cache thrashing, context-window overflow, and silent database corruption from hallucinated entities**.

All manuscripts, story bibles, and SQLite FTS5 indices stay on your local disk, BYOK credentials stay in your OS Keychain, and every AI-proposed entity or outline mutation goes through a **Human-in-the-Loop Proposal Card** before touching canon.

---

## Core Capabilities & Agent Harness Highlights

- **8-Crate Rust Service Architecture (`Rig 0.45` + `SQLite FTS5`)**:
  - Dedicated Rust crates for persistence (`archilore-library`), atomic manuscript block I/O (`archilore-blocks`), OS keychain isolation (`archilore-secrets`), multi-provider LLM clients (`archilore-models`: OpenAI Responses, Anthropic, Gemini, DeepSeek, Groq, Ollama, Zhipu GLM, OpenRouter & custom endpoints), governed tools (`archilore-narrative`), declarative `SKILL.md` packs (`archilore-skills`), and turn/context orchestration (`archilore-agent`).
  - **Zero lock contention**: SQLite connections never stay locked across streaming LLM network `await` points; chapter files write via fsynced temp-file atomic swap; macOS release ships as an **11.00 MiB DMG** (`32.07 MiB .app`).
- **Cache-Stable `L0–L3` Context Assembler & `L0–L5` Tiered Degradation**:
  - Strictly separates the **cacheable system prefix** (`System Contract` → `Book Style/POV/Axioms` → `Lore Catalog` → `Rolling Volume/Chapter Summaries`) from dynamic per-turn context (Aho-Corasick + 2-char CJK entity matches, scene character states `as_of` current chapter, and active manuscript cursor window).
  - Keeps system prefixes **100% byte-identical** across `Draft`, `Check`, and `Plan` modes to maximize provider Prompt Cache hit rates.
  - Sheds whole context tiers (`L0–L5`) deterministically when budgets tighten and auto-recovers from provider context-length errors without ever silently truncating the author's prompt or selected passage, logging full `TurnProvenance`.
- **16-Tool Governance & Human-in-the-Loop Proposal Pattern**:
  - **8 read-only retrieval tools** (`get_lore`, `search_lore`, `read_chapter`, `search_manuscript`, `get_state`, `get_outline`, `use_skill`, `read_skill_file`) share a bounded per-turn `read_budget_chars` quota, while inline rewrite prunes tool schemas down to the **2 relevant tools** to prevent schema noise.
  - **7 mutating tools** (`propose_character`, `propose_location`, `propose_entry`, `propose_thread`, `propose_state_change`, `propose_outline_change`, `delete_outline_node`) run two-layer book/series entity disambiguation and stage interactive **Proposal Cards**—zero silent writes to your story bible.
- **Incremental Memory Distillation & Branching Agentic UX**:
  - Background chapter/volume summarization keyed by manuscript SHA-256 hash (resumable, never overwrites author-edited summaries, deterministic offline fallback); incremental paragraph FTS5 + 2-char CJK mention indexing (`~16 ms` rename refresh).
  - DAG branching chat sessions (`ReactFlow`), instant streaming cancellation via `tokio::sync::watch`, in-place continuation, premise-to-beat `PlanPage`, chapter snapshots/diff restore, 4 eye-care paper themes, and clean `EPUB 3` / `TXT` / folder export.

---

## System & Context Architecture

```mermaid
flowchart TB
  subgraph UI["React 19 + TipTap + ReactFlow + Zustand"]
    ED["Manuscript Editor, BeatStrip & Snapshots"]
    PL["Plan-to-Prose & Lore Timeline"]
    AG["DAG Co-Write Panel & ProposalInbox"]
  end

  UI <-->|"Typed Tauri Commands + chat:stream"| Tauri["src-tauri (Capabilities & Domain Handlers)"]

  subgraph Rust["Rust 8-Crate Workspace (Zero DB Lock Across Network Await)"]
    AGT["archilore-agent\nL0-L3 Context · L0-L5 Degradation · Distillation"]
    NAR["archilore-narrative\n8 Budgeted Read Tools + 7 HITL Proposal Tools"]
    SKL["archilore-skills\n11 Declarative SKILL.md Packs"]
    MOD["archilore-models\nRig 0.45 Native Multi-Provider Clients"]
    LIB["archilore-library\nSQLite WAL + FTS5 + 2-Char CJK Index"]
    BLK["archilore-blocks\nAtomic Chapter Block Store"]
    SEC["archilore-secrets\nOS Keychain BYOK"]
  end

  Tauri --> AGT & LIB & BLK & SEC
  AGT --> NAR & SKL & MOD & LIB
```

---

## Reproducible Verification & Agent Eval Scorecard

Every engineering claim is backed by offline, deterministic automated gates in this repository:

| Verification Gate | Command | Result |
| --- | --- | --- |
| **7-Dimension Deterministic Agent Eval** | `cargo test -p archilore-agent --test agent_eval` | **17 / 17 (100%) PASS** in `~3.5s` against local mock OpenAI server: `100%` byte-identical cross-mode system cache prefix, `0` key/payload leaks across 4 paths, `L0–L5` non-truncating degradation, mode tool-pruning (`2` vs `16`), chunked rewrite integrity, resumable distillation, `~16 ms` CJK index refresh |
| **Rust Workspace Contract Suites** | `cargo test --workspace` | **91 / 91 PASS** across `agent` (`40`), `library` (`30`), `narrative` (`7`), `models` (`6`), `secrets` (`3`), `skills` (`3`), `blocks` (`2`) |
| **Frontend & IPC Contract Suites** | `pnpm run typecheck && pnpm test` | **87 / 87 PASS** across 15 Vitest suites (`< 0.5s`), verifying bidirectional Tauri command/permission parity, outline cascade rules, provenance, and save queues |

---

## Quick Start

### Prerequisites

- **Node.js** `20+` and **pnpm** `9+` (`10+` recommended)
- **Rust** `1.97+` and platform Tauri v2 native prerequisites (Xcode Command Line Tools on macOS; WebKit2GTK on Linux; WebView2 on Windows)

### Development & Build

```bash
pnpm install

# Launch the full Tauri 2 desktop studio in development mode
pnpm dev

# Run frontend & Rust verification suites
pnpm run typecheck
pnpm test
cargo test --workspace

# Build production frontend assets or native desktop installer (.dmg / .app / NSIS)
pnpm run build
pnpm build:tauri
```

---

## Workspace Structure & AI-Native Engineering Map

Structured for human clarity and AI coding agents (Claude Code, Codex, Cursor):

```text
archilore/
├── CLAUDE.md                     # Concise Claude Code harness entrypoint & quality gates
├── AGENTS.md                     # Authoritative engineering charter & UI/UX non-negotiables
├── GLOSSARY.md                   # Ubiquitous domain & Agent Harness vocabulary
├── DESIGN.md                     # Refactoring UI visual hierarchy & 4 paper theme tokens
├── .claude/                      # Scoped Claude Code verification permissions & dev launch
├── src/renderer/                 # React 19, TipTap editor, PlanPage, DAG chat & Zustand stores
├── src/shared/                   # Bidirectional IPC contracts, channel constants & rules
├── src-tauri/                    # Tauri 2 capabilities, permissions & modular Rust commands
├── crates/
│   ├── archilore-library/        # SQLite WAL repository, FTS5 + CJK search, beats, snapshots, EPUB
│   ├── archilore-blocks/         # Crash-safe atomic JSON manuscript block files
│   ├── archilore-secrets/        # OS Keychain BYOK storage & non-secret provider metadata
│   ├── archilore-models/         # Rig 0.45 multi-provider clients, model sync & redaction
│   ├── archilore-narrative/      # 16 narrative tools, read budgets & HITL proposal disambiguation
│   ├── archilore-skills/         # Declarative SKILL.md parser & 11 built-in authoring packs
│   └── archilore-agent/          # L0-L3 context layers, L0-L5 degradation, distillation & evals
├── evals/                        # Benchmark case definitions & provider pricing metadata
└── docs/                         # Architecture guide, ADRs, AI_DESIGN, SECURITY & specs
```

Browse [`docs/README.md`](./docs/README.md) for the complete specification and ADR index.

---

## Privacy & Security Boundary

- Manuscripts, SQLite databases, and snapshots remain strictly on your local filesystem.
- API keys are stored in the native OS Keychain (`macOS Keychain`, `Windows Credential Manager`, `Linux Secret Service`) and scrubbed from error logs (`[redacted]`).
- When invoking a cloud LLM endpoint, only the context packet assembled for that turn (active rules, relevant lore cards, selected manuscript window, and prompt—transparently inspectable in `TurnProvenance`) is sent directly from your machine to your chosen provider. See [`docs/specs/SECURITY.md`](./docs/specs/SECURITY.md).

---

## License

Released under the [MIT License](./LICENSE).

# ADR 0001: Tauri 2 + Rust Single-Engine SQLite, Atomic Manuscript Blocks, and Keychain Isolation

- **Status**: Accepted (2026-10-29)
- **Context**: An early prototype ran Electron + Node sidecar + Drizzle/better-sqlite3, resulting in ~100+ MiB bundle overhead, split persistence paths, and contention risks when long-running streaming LLM turns overlapped with rapid editor autosaves or keychain reads.
- **Decision**:
  1. Consolidate all desktop services into a **Rust 8-Crate Workspace** hosted behind typed **Tauri 2** commands (`src-tauri/`).
  2. Enforce a **single SQLite gateway** (`crates/archilore-library`, `rusqlite` bundled + WAL + parameterized queries); the WebView never opens SQLite or constructs SQL.
  3. Store chapter prose in **dedicated JSON block files** (`crates/archilore-blocks`) updated via write-temp-fsync-rename atomic replacement, serialized per chapter on the frontend queue.
  4. Isolate BYOK API keys in the **OS Keychain** (`crates/archilore-secrets`), caching non-secret provider metadata in `provider-meta.json` so UI status checks and background session notes never trigger keychain prompts.
  5. **Never hold a SQLite lock across an LLM HTTP `await`**: snapshot inputs before the network call and commit turn records/proposals in short bounded transactions afterward.
- **Consequences**:
  - **Positive**: macOS release bundle shrinks to **11.00 MiB DMG** (`32.07 MiB .app`); zero database lock contention during multi-minute streaming or background distillation; crash-safe chapter saves; strict secret isolation.
  - **Trade-offs**: Every cross-boundary feature requires synchronized Rust command types, TypeScript shared contracts (`src/shared/`), and Tauri capability permissions (`src-tauri/permissions/`), enforced via `tests/unit/tauri-contracts.test.ts`.

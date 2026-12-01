# Archilore — 筑界

[![CI](https://github.com/dxc111/archilore/actions/workflows/ci.yml/badge.svg)](https://github.com/dxc111/archilore/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Tauri 2](https://img.shields.io/badge/Desktop-Tauri_2-24c8db?logo=tauri)](./src-tauri/)
[![Rust](https://img.shields.io/badge/Rust-8--Crate_Workspace-dea584?logo=rust)](./Cargo.toml)
[![React 19](https://img.shields.io/badge/UI-React_19_%2B_TipTap-61dafb?logo=react)](./package.json)

[English](./README.md) | **简体中文**

> **面向长篇连载与严肃虚构创作的本地优先 AI 伴写工作台与 Rust Agent Harness。**

**Archilore（筑界）** 采用 **Tauri 2 + React 19 / TipTap + Rust 8-Crate Workspace（Rig 0.45 + SQLite FTS5）** 构建，直面长篇虚构创作中最棘手的四大工程痛点：**十万至百万字连载的设定漂移、频繁切换任务导致的 Prompt Cache 失效、上下文超限静默截断，以及模型幻觉静默污染核心设定库**。

所有稿件、设定档案与全文索引均保存在本机磁盘，BYOK 密钥隔离保存在操作系统钥匙串；任何新人物、地点、状态变更或大纲调整均须经过**创作者终审提议卡（Human-in-the-Loop Proposal Card）**确认后才原子化落盘。

---

## 核心能力与工程亮点

- **Rust 8-Crate 分层架构与零锁竞争持久化**：
  - 将作品库（`archilore-library`）、原子正文块存储（`archilore-blocks`）、系统钥匙串（`archilore-secrets`）、多厂商模型客户端（`archilore-models`，基于 Rig 0.45 原生接入 OpenAI Responses、Anthropic、Gemini、DeepSeek、Groq、Ollama、智谱 GLM、OpenRouter 及自定义兼容端点）、16 个叙事工具（`archilore-narrative`）、声明式写作技法包（`archilore-skills`）与伴写编排内核（`archilore-agent`）彻底解耦。
  - **数据库锁绝不跨网络等待持有**：SQLite 参数化事务仅在请求前后瞬时读写，章节正文采用临时文件 fsync 原子替换，macOS Release 安装包仅 **11.00 MiB DMG**（`.app` 32.07 MiB）。
- **缓存稳定的 `L0–L3` 上下文装配与 `L0–L5` 整级预算降级**：
  - 严格隔离**稳定可缓存 System 前缀**（系统契约 → 本书文风/人称/规则 → 设定目录 → 滚动卷章前情）与**本轮动态材料**（Aho-Corasick + 双字中文提及索引命中的人物/地点卡、截至本章的状态、光标窗口正文与当前任务），确保跨起草、核对、规划模式的 System 前缀 **100% 字节一致**。
  - 窗口吃紧时按 `L0–L5` 整级精简并在 `TurnProvenance` 中透明披露，遇厂商超长报错自动回写实际窗口上限并降一级重试，**绝不静默截断作者请求或选段草稿**。
- **16 工具权限治理与创作者终审制（Proposal Pattern）**：
  - **8 个只读检索工具**共享单轮字符查阅额度（`read_budget_chars`），选段改写模式精准裁剪为仅下发 **2 个必要工具**，杜绝无关 Schema 干扰与工具输出撑爆窗口。
  - **7 个变更类工具**强制执行“本书 + 所属系列”双层同名/别名消歧并生成结构化**提议卡**，未经作者采纳绝不写入数据库。
- **增量记忆整理与沉浸式创作流**：
  - 基于章节 SHA-256 源码哈希的后台断点续传摘要整理（作者手写摘要只标过期不覆盖，无模型时自动走确定性保底摘要）；SQLite FTS5 + 双字人名提及表增量刷新（改名重索引约 **16 ms**）。
  - 支持推演分叉对话树（`ReactFlow`）、`tokio::sync::watch` 流式即时取消与原位续写、从故事前提到章节节拍（`BeatStrip`）的细纲工作台、章节历史快照比对恢复、4 套纸张护眼主题（白纸 / 墨砚暗黑 / 豆沙绿 / 羊皮纸），以及 `EPUB 3` / `TXT` / 文件夹导出。

---

## 系统架构

```mermaid
flowchart TB
  subgraph UI["React 19 + TipTap + ReactFlow + Zustand"]
    ED["沉浸正文编辑器 · 节拍条 · 章节快照"]
    PL["细纲规划台 · 状态时间线 · 全书检索"]
    AG["分叉伴写面板 · 提议收件箱 · 来源披露"]
  end

  UI <-->|"双向强类型 Tauri 命令 + chat:stream"| Tauri["src-tauri（具名命令与细粒度权限）"]

  subgraph Rust["Rust 8-Crate Workspace（数据库锁不跨模型等待持有）"]
    AGT["archilore-agent\nL0-L3 上下文 · L0-L5 降级 · 记忆蒸馏"]
    NAR["archilore-narrative\n8 个限额只读工具 + 7 个提议工具"]
    SKL["archilore-skills\n11 套内置 SKILL.md 写作技法包"]
    MOD["archilore-models\nRig 0.45 多厂商原生接入与密钥脱敏"]
    LIB["archilore-library\nSQLite WAL + FTS5 + 双字中文提及索引"]
    BLK["archilore-blocks\n临时文件原子替换正文存储"]
    SEC["archilore-secrets\n系统钥匙串隔离"]
  end

  Tauri --> AGT & LIB & BLK & SEC
  AGT --> NAR & SKL & MOD & LIB
```

---

## 自动化质量门禁与评测实证

仓库内所有核心指标均可通过离线确定性测试套件直接复跑验证：

| 验证门禁 | 执行命令 | 实测结果 |
| --- | --- | --- |
| **7 维确定性 Agent 评测套件** | `cargo test -p archilore-agent --test agent_eval` | 本地 Mock OpenAI 服务实测 **17 / 17（100%）通过**（约 `3.5s`）：跨模式 System 前缀 **100% 字节一致**、4 路径隐私 **0 泄露**、`L0–L5` 零静默截断、改写模式精准裁剪至 **2 个工具**、分段改写完整性、蒸馏断点恢复、双字中文改名重索引 **~16 ms** |
| **Rust Workspace 行为契约测试** | `cargo test --workspace` | **91 / 91 全通过**（覆盖 `agent`、`library`、`narrative`、`models`、`secrets`、`skills`、`blocks` 七大核心 crate） |
| **前端与双向 IPC 契约测试** | `pnpm run typecheck && pnpm test` | **87 / 87 全通过**（15 个测试文件，`< 0.5s`），交叉校验 Tauri 命令名、权限配置、大纲级联软删除与保存队列 |

---

## 快速开始

### 环境要求

- **Node.js** `20+`、**pnpm** `9+`（推荐 `10+`）
- **Rust** `1.97+`，以及当前操作系统的 Tauri v2 原生构建依赖

### 本地运行与构建

```bash
pnpm install
pnpm dev              # 启动 Tauri 2 桌面工作台
pnpm run typecheck    # TypeScript 双端严格类型检查
pnpm test             # 运行 87 项前端与契约单测
cargo test --workspace # 运行 91 项 Rust 契约测试与 7 维 Agent 评测
pnpm build:tauri      # 构建当前系统的原生桌面安装包
```

---

## 文档与 AI-Native 工程导航

本仓库采用面向人类工程师与 AI Coding Agent（Claude Code / Codex / Cursor）协同的渐进式文档索引：

| 文档 | 说明 |
| --- | --- |
| [`CLAUDE.md`](./CLAUDE.md) | Claude Code 快速入口、必跑质量门禁与按主题文档路由表 |
| [`AGENTS.md`](./AGENTS.md) | 最高工程宪章、品牌与作者术语规范、UI/UX 法则与历史反模式黑名单 |
| [`GLOSSARY.md`](./GLOSSARY.md) | 创作领域与 Agent Harness 统一语言词典 |
| [`DESIGN.md`](./DESIGN.md) | 视觉层级、留白规范与四套纸张护眼色彩体系 |
| [`docs/README.md`](./docs/README.md) | 完整文档总索引（含系统架构、ADR 0001/0002、`AI_DESIGN.md`、`PLAN_TO_PROSE.md`、`SECURITY.md` 等） |

---

## 许可证

基于 [MIT License](./LICENSE) 开源。

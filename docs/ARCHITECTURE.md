# ArchiLore 系统架构

## 1. 系统上下文 (C4 Level 1)

ArchiLore 是一个 **Local-First** 的 Electron 桌面应用。用户的创作数据 100% 存储在本地，AI 调用通过用户自备的 API Key (BYOK) 直连 LLM 官方端点。

### 外部交互

| 外部系统 | 交互方式 | 说明 |
|:---|:---|:---|
| LLM Provider (OpenAI/Gemini/Ollama) | HTTPS API (用户自备 Key) | 伴写生成、设定审计、摘要生成 |
| 图像生成 (ComfyUI/DALL-E) | HTTP API / 本地进程 | 角色立绘、场景概念图 |
| TTS 引擎 (Kokoro/XTTS) | 本地 ONNX / API | 对白配音、角色音色 |
| 云存储 (WebDAV/S3) | E2EE 加密同步 | 用户自有存储，零知识盲化 |

## 2. 容器视图 (C4 Level 2)

### 进程隔离架构

```
┌─────────────────────────────────────────────────────────────┐
│                    Electron Application                      │
│                                                              │
│  ┌──────────────────┐  contextBridge  ┌──────────────────┐  │
│  │   Renderer        │ ◄────────────► │   Main Process    │  │
│  │   (Chromium)      │   typed IPC    │   (Node.js)       │  │
│  │                   │                │                    │  │
│  │  • React 19       │                │  • Pi Agent Core   │  │
│  │  • TipTap Editor  │                │  • L0~L3 Memory    │  │
│  │  • ReactFlow      │                │  • BYOK Manager    │  │
│  │  • Zustand Store  │                │  • Sync Engine     │  │
│  │                   │                │  • Export Engine    │  │
│  └──────────────────┘                └────────┬───────────┘  │
│                                                │              │
│                                      ┌─────────▼──────────┐  │
│                                      │  Utility Processes  │  │
│                                      │                     │  │
│                                      │  • Typst WASM      │  │
│                                      │  • Kokoro TTS ONNX │  │
│                                      │  • Argon2id Crypto  │  │
│                                      └─────────────────────┘  │
│                                                               │
│  ┌───────────────────────────────────────────────────────┐   │
│  │                   Local Storage                        │   │
│  │  SQLite DB │ Block Files │ Asset Cache │ CRDT State   │   │
│  └───────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 安全边界

- **渲染进程**: `sandbox: true` + `contextIsolation: true` + `nodeIntegration: false`
- **IPC 通信**: 仅通过 `contextBridge` 暴露的白名单 API
- **密钥存储**: Electron `safeStorage` → 系统原生钥匙串 (Keychain/DPAPI)
- **LLM 调用**: 渲染进程不直接持有 API Key，由主进程代理调用

## 3. 组件视图 (C4 Level 3)

### 3.1 Pi Agent 微内核 (基于 earendil-works/pi)

ArchiLore 的 AI 微内核基于开源 **[Pi Agent Harness](https://github.com/earendil-works/pi)** 构建：
- **`@earendil-works/pi-agent-core`**: 负责 Agent 运行时状态机、工具调用（Tool Calling）、事件流式分发（Event Streaming）、上下文变换钩子（`transformContext`）及单回合终止判断（`shouldStopAfterTurn`）。
- **`@earendil-works/pi-ai`**: 统一的多模型 API 驱动层，原生支持 OpenAI、Anthropic、Google Gemini、Ollama、DeepSeek、Groq 等主流 Provider，支持流式输出、推理思考过程提取（Thinking Content）、TypeBox Schema 强类型参数校验。

| 模块/特性 | 实现机制 | 说明 |
|:---|:---|:---|
| **Agent 状态机** | `Agent` (`pi-agent-core`) | 管理多轮对话上下文、工具调用闭环与中断恢复 |
| **L0~L3 记忆装配** | `transformContext()` | 在每次调用 LLM 前动态组装世界观公理、图谱实体、滚动摘要与在场角色 |
| **统一多模型调用** | `createModels()` (`pi-ai`) | 支持用户自备 API Key (BYOK) 直连各厂商端点 |
| **设定审计工具** | `AgentTool` | 提供 `audit_setting`、`query_lore`、`update_summary` 等内置工具供 Agent 决策 |
| **流式反馈** | `agent.subscribe()` | 将 `text_delta`、`toolcall_start` 等事件通过 IPC 实时推送至渲染进程 |
| **伏笔与状态追踪** | `afterToolCall` 钩子 | 工具执行完毕后自动更新 SQLite 中的伏笔池与好感度状态 |

### 3.2 分层记忆引擎

详见 [MEMORY_SYSTEM.md](MEMORY_SYSTEM.md)

### 3.3 导出引擎

| 格式 | 引擎 | 产物 |
|:---|:---|:---|
| EPUB | epub-gen / Pandoc | 标准电子书 (.epub) |
| 印刷 PDF | Typst WASM | 出血位 + CMYK + 装订边距 (.pdf) |
| 剧本 | screenplay-tools | Final Draft (.fdx) |
| 学术 | LaTeX 模板 | IEEE/ACM 投稿包 (.tex + .bib) |
| 纯文本 | 内置 | UTF-8 文本 (.txt) |

## 4. 数据模型

### 核心实体关系

```
Project 1──* Axiom          (项目拥有多条世界观公理)
Project 1──* Character       (项目拥有多个角色)
Project 1──1 OutlineTree     (项目拥有一棵大纲树)
OutlineTree 1──* OutlineNode (大纲树包含多个节点)
OutlineNode 1──* ContentBlock(节点包含多个内容块)
OutlineNode *──* Character   (节点关联多个角色)
OutlineNode *──* Foreshadowing(节点标记伏笔)
Character 1──* Relationship  (角色拥有多个关系)
Character 1──* PortraitAsset (角色拥有多张立绘)
```

### 存储策略

| 数据类型 | 存储方式 | 理由 |
|:---|:---|:---|
| 项目/角色/公理元数据 | SQLite | 结构化查询、关系完整性 |
| 正文 ContentBlock | 文件系统 (JSON) | Block 分块、懒加载、便于 diff |
| 立绘/音频 | 文件系统 | 二进制资源独立管理 |
| L1 知识图谱 | SQLite 表 | 实体-关系查询 |
| L2 滚动摘要 | SQLite | 按层级聚合查询 |
| 同步状态 | SQLite | 增量同步元数据 |

## 5. 设计决策记录 (ADR)

### ADR-001: 选择 Electron 而非 Tauri
- **决策**: 使用 Electron
- **理由**: TipTap/ProseMirror 生态依赖 Chromium；Typst WASM、Kokoro ONNX 需要完整 V8/WASM 运行时；Electron `safeStorage` 和 `utilityProcess` 是成熟的安全/性能方案
- **权衡**: 包体积较大（~150MB），但可通过 differential update 缓解

### ADR-002: 选择 TipTap 而非 Slate/Lexical
- **决策**: 使用 TipTap (ProseMirror)
- **理由**: Mention 插件原生支持 `@` 唤出；Yjs 协同编辑绑定成熟（y-prosemirror）；插件生态最丰富
- **权衡**: ProseMirror 学习曲线较陡，但 TipTap 封装降低了复杂度

### ADR-003: 选择 XChaCha20-Poly1305 而非 AES-256-GCM
- **决策**: E2EE 同步使用 XChaCha20-Poly1305
- **理由**: 24 字节 nonce 消除多设备分布式环境下的 nonce 重用风险；性能与 AES-GCM 相当
- **权衡**: 非 NIST 标准，但已被广泛采用 (libsodium, WireGuard)

# Archilore 系统架构

## 1. 系统上下文 (C4 Level 1)

Archilore 是一个 **Local-First** 的 Electron 桌面应用。用户的创作数据 100% 存储在本地，AI 调用通过用户自备的 API Key (BYOK) 直连 LLM 官方端点。

### 外部交互

| 外部系统 | 交互方式 | 说明 |
|:---|:---|:---|
| LLM Provider (OpenAI/Gemini/Anthropic/DeepSeek/智谱 GLM/Ollama/Codex/Custom) | HTTPS API (用户自备 Key - BYOK) | 伴写推演、设定审计、去 AI 味润色、节奏爽点雷达、摘要代谢与书名生成 |
| 图像生成 (ComfyUI/DALL-E/Midjourney) | HTTP API / 本地进程 / 提示词锚点 | 角色立绘 Visual Anchor、场景概念图 |
| TTS 引擎 (Kokoro/XTTS) | 本地 ONNX / API | 对白配音、角色专属音色库 |
| 云存储 (WebDAV/S3) | E2EE 加密同步 | 用户自有存储端点，零知识盲化密文传输 |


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

Archilore 的 AI 微内核基于开源 **[Pi Agent Harness](https://github.com/earendil-works/pi)** 构建：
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

详见 [AGENT_SYSTEM.md](specs/AGENT_SYSTEM.md)

### 3.2 分层记忆引擎

详见 [MEMORY_SYSTEM.md](specs/MEMORY_SYSTEM.md)

### 3.3 导出引擎

| 格式 | 引擎 | 产物 |
|:---|:---|:---|
| EPUB | epub-gen / Pandoc | 虚构作品电子书 (.epub) |
| 印刷 PDF | Typst WASM | 小说与设定集的出血位 + CMYK + 装订边距 (.pdf) |
| 剧本 | screenplay-tools | 影视与短剧 Final Draft (.fdx) |
| 纯文本 | 内置 | UTF-8 文本 (.txt) |

导出只服务虚拟写作。不提供学术论文、学位论文或 IEEE / ACM / Springer 投稿包。

## 4. 数据模型与持久化体系

### 4.1 核心实体关系

```
Workspace 1──* Project        (一个 IP 宇宙包含多部作品/故事)
Workspace 1──* Axiom          (宇宙内共享的 L0 世界观绝对法则)
Workspace 1──* Character      (宇宙内共享的人物角色池)
Workspace 1──* KnowledgeEntity(宇宙内共享的 L1 实体知识图谱)

Project 1──1 OutlineTree      (作品拥有独立的大纲树)
OutlineTree 1──* OutlineNode  (大纲树包含篇卷与章节节点)
OutlineNode 1──* ContentBlock (节点包含正文内容块)
OutlineNode *──* Character    (场景/章节关联出场角色)
OutlineNode *──* Foreshadowing(章节标记伏笔与暗线状态)

Character 1──* Relationship   (角色之间拥有网状关系)
Character 1──* PortraitAsset  (角色拥有专属立绘与视觉锚点)

Project 1──* ChatSession      (作品关联多个伴写与推演灵感会话)
ChatSession 1──* ChatMessage  (会话包含 DAG 树状消息节点，支持时间旅行)
```

### 4.2 存储策略与 Drizzle ORM

| 数据类型 | 存储方式 | 治理机制 | 理由 |
|:---|:---|:---|:---|
| **元数据与结构化数据** | SQLite (`drizzle-orm/better-sqlite3`) | 强类型 Schema (`src/main/storage/schema/*`) | 杜绝裸露手写 SQL；支持跨表强类型关联与编译期类型安全 |
| **物理保管库 (Vault)** | 本地文件系统目录 | 文件夹绑定与 Git 支持 | 用户对数据拥有 100% 本地物理控制权，系列作品物理打包 |
| **正文 ContentBlock** | 文件系统 (JSON Blocks) | 块级懒加载 | 支持快速渲染超长篇章节、精细化差分对比 (Diff) |
| **多媒体与生图资产** | 本地文件系统缓存 | 哈希寻址与缓存管理 | 二进制资产与数据库解耦，防止数据库膨胀 |
| **L0/L1/L2 记忆库** | SQLite (Drizzle ORM) | Attention Sinks + 记忆代谢 | 设定检索、去重消歧、级联汇总 |
| **会话 DAG 消息树** | SQLite (Drizzle ORM) | 树状 parentId + Tool Pruning | 支持无损平行世界分支、历史版本时间旅行与 Token 节约 |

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

### ADR-004: 选用 Drizzle ORM 全面取代手写原生 SQL
- **决策**: 数据库持久层统一迁移至 Drizzle ORM (`drizzle-orm/better-sqlite3`)
- **理由**: 创作者明确指示避免手写原生 SQL 字符串；Drizzle ORM 具备零运行时抽象开销（Zero Overhead）、保留标准 SQL 心智模型、并提供编译期全量 TypeScript 类型推导；极大简化表关联、软删除与增量迁移管理。
- **权衡**: 需维护模式定义文件（`src/main/storage/schema/*.ts`），但彻底终结了字段手误导致的隐蔽运行时 Bug。

### ADR-005: 确立多 IP 宇宙 (Workspace) 与双层隔离架构
- **决策**: 引入 `Workspace (IP 宇宙 / 创作集)` 作为最高世界观自治单元，与 `Project (单本作品)` 双层解耦
- **理由**: 系列长篇小说或影视剧本需要共享同一套 L0 物理/魔法法则与核心角色谱系；同时，不同题材宇宙（如仙侠 vs 科幻）必须绝对物理隔离，防止大模型推演时发生跨宇宙设定串味与公理污染。
- **权衡**: 增加了概念层级，但通过“默认主宇宙”平滑覆盖单本小作者，对专业系列创作者提供了无可替代的设定资产复用能力。


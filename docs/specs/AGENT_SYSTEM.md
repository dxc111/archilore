# Archilore AI Agent 架构与系统设计

## 1. 概述与设计哲学

在长篇网文与虚构叙事创作中，传统的“Chatbot 对话框”或“端到端代写”存在致命弊端：
1. **上下文遗忘与发散**：数十万字后，AI 丢失早期世界观设定，人物战力崩溃、性格漂移。
2. **创作者主权丧失**：黑盒生成的大段文本充斥“AI 味”，且难以介入角色关系与因果推演。
3. **Token 消耗爆炸**：每一次对话重复携带庞大设定，过往工具返回结果堆积导致费用剧增。

Archilore 的 AI Agent 系统以 **“协同伴写者 (Co-writer) + 设定守门人 (Lorekeeper)”** 为核心定位，构建在开源的微内核 **`@earendil-works/pi-agent-core`** 与 **`@earendil-works/pi-ai`** 之上。遵循 **Local-First** 与 **BYOK (Bring Your Own Key)** 原则，通过**分层记忆装配**、**专用叙事工具链**、**提议卡模式 (Proposal Pattern)**、**DAG 分支时间旅行**与**长期记忆代谢引擎**，实现长篇创作全生命周期的严谨协同。

---

## 2. 总体架构蓝图

```mermaid
flowchart TB
    subgraph Client ["渲染进程 / 创作者界面 (Renderer)"]
        ChatUI["伴写灵感面板 (PiAgentPanel)"]
        BranchNav["DAG 分支选择器 (时间旅行)"]
        ProposalCard["角色提议卡 (Proposal Modal)"]
        Editor["TipTap 正文编辑器 (@引用在场实体)"]
    end

    subgraph IPC ["Typed IPC 通信网关 (contextBridge)"]
        IpcAgent["agent:stream / chat:* / memory:*"]
    end

    subgraph Kernel ["Pi Agent 叙事微内核 (Main Process)"]
        Runner["pi-agent-core Agent Runner"]
        StateEngine["单回合状态机 & 动态停止拦截"]
        Sinks["Attention Sinks 锚定窗口组装"]
        Pruner["Tool Result 动态剪枝器 (Pruning)"]
    end

    subgraph Tools ["专属叙事工具集 (Narrative Tools)"]
        ToolAudit["设定与公理审计 (audit_lore)"]
        ToolForeshadow["伏笔确认 (record_foreshadowing)"]
        ToolProposal["角色提议卡 (propose_character)"]
        ToolPacing["节奏与留白评估 (evaluate_pacing)"]
        ToolDeAI["祛 AI 味润色 (clean_de_ai)"]
    end

    subgraph Disambiguation ["实体消歧引擎"]
        Disambig["双层消歧 (母体宇宙 + 作品级别名探测)"]
    end

    subgraph MemoryAndStorage ["本地分层存储 (Local SQLite & Blocks)"]
        L0["L0: 绝对世界观公理 (axioms)"]
        L1["L1: 知识图谱 (characters / relationships / ke)"]
        L2["L2: 记忆代谢层 (rolling_summaries / foreshadowing)"]
        DAGStorage["会话 DAG 树 (chat_sessions / chat_messages)"]
    end

    ChatUI -->|用户提问 / 情节推演| IpcAgent
    IpcAgent --> Runner
    Runner --> Sinks
    Sinks -->|装配首尾锚点与中间折叠| Runner
    Runner --> Tools
    ToolProposal --> Disambiguation
    Disambiguation -->|查询现有实体库| L1
    ToolProposal -->|生成提议草案| ProposalCard
    ProposalCard -->|创作者确认采纳| L1
    Tools --> ToolAudit
    ToolAudit -->|合规校验| L0
    Runner -->|多轮工具调用结果| Pruner
    Pruner -->|压缩过期 JSON| DAGStorage
    Runner -->|会话归档触发| L2
    Editor -->|在场实体注入| Sinks
```

---

## 3. Pi Agent 微内核机制

### 3.1 核心技术选型
- **`@earendil-works/pi-agent-core`**: 轻量、解耦的 Agent 运行时，提供标准化的 `Agent` 状态机、工具绑定机制、执行循环生命周期钩子（`transformContext`、`afterToolCall`）以及基于规则的流控中断。
- **`@earendil-works/pi-ai`**: 统一的多模型驱动库，适配 OpenAI、Anthropic、Google Gemini、DeepSeek、Ollama 等端点，输出标准化 TypeBox Schema，并支持 Thinking Content（推理链思考内容）流式提取。

### 3.2 运行时生命周期循环
每次创作者在伴写面板发送输入或请求推演时，Agent 按照如下状态机闭环执行：

```
[创作者输入]
     │
     ▼
┌────────────────────────────────────────────────────────┐
│ 1. transformContext 拦截钩子                           │
│    • 提取当前分支链路 (getActivePathMessages)           │
│    • 执行 Attention Sinks 组装 (保留首尾，折叠中间)      │
│    • 注入 L0 公理头部 + L1 在场角色 + L2 滚动摘要        │
└────────────────────────────────────────────────────────┘
     │
     ▼
┌────────────────────────────────────────────────────────┐
│ 2. 调用 LLM (Streaming 模式)                           │
│    • 推送 text_delta、thinking_delta 到渲染端          │
└────────────────────────────────────────────────────────┘
     │
     ├───────────── 没有工具调用 ────────────┐
     ▼                                        ▼
┌────────────────────────┐         ┌────────────────────┐
│ 3. 解析 Tool Calls     │         │ 结束回合 (Done)     │
│    • 校验 TypeBox 参数 │         │ 保存 Assistant 消息│
└────────────────────────┘         └────────────────────┘
     │
     ▼
┌────────────────────────────────────────────────────────┐
│ 4. 本地沙盒执行工具 (execute)                          │
│    • 设定审计 / 角色提议 / 伏笔写入                     │
│    • 推送 toolcall_start / toolcall_end 到渲染端        │
└────────────────────────────────────────────────────────┘
     │
     ▼
┌────────────────────────────────────────────────────────┐
│ 5. Tool Result 动态剪枝 (Pruning)                      │
│    • 将过期过长工具返回值精炼压缩                       │
│    • 回写到 chat_messages 表                            │
└────────────────────────────────────────────────────────┘
     │
     ▼
   [返回步骤 1 开启下一迭代，直至达成终止条件]
```

---

## 4. 分层上下文装配与 Attention Sinks 机制

为防止数十轮推演导致的上下文发散与 Token 浪费，Archilore 结合了大模型注意力吸收（Attention Sinks）原理与分层记忆系统：

### 4.1 上下文组装切片
在 `transformContext` 注入的上下文包含以下固定切片（按权重优先级排列）：

| 层级 | 名称 | 注入位置 | 作用与机制 | Token 预算 |
|:---|:---|:---|:---|:---|
| **L0** | **绝对公理** | System Prompt 头部 | 世界观铁律、力量体系上限、物理/魔法法则，固定不变，**100% 命中 Prompt Caching** | < 500 |
| **L2** | **前情提要** | System Prompt 中部 | 当前卷/章的前置滚动高密度摘要，确保承上启下 | 300~800 |
| **L1** | **在场网络** | Context 首段 | 当前场景中通过 `@` 明确激活的角色、当前地点设定、未回收伏笔 | 500~1200 |
| **Sink** | **首端锚点** | Messages[0] | 本次会话最初的创作者目标（如“设计第三章地牢逃脱暗线”），永久保留 | 100~300 |
| **Fold**| **折叠摘要** | Messages[1] | 当历史超过保留窗口时，中间轮次的讨论被自动压缩为单条协商备忘 | < 200 |
| **Tail** | **活跃滑动窗** | Messages[2..N] | 保留最近 $K$ 轮（默认 4 条）最新交互，保证对话自然流畅 | 动态分配 |

### 4.2 Attention Sinks 算法实现 (`assembleAttentionSinksContext`)
- **头部锚定 (Head Anchor)**: 永远保留第 1 条 User Prompt，防止大模型在 5 轮以上交互后出现目标漂移。
- **尾部窗口 (Tail Window)**: 保留最近 $K$ 条原始消息，保证当下对白和指令的精确上下文。
- **中间折叠 (Middle Folding)**: 将 `[1, -K]` 区间内的消息压缩为结构化 Bullet Points：
  ```markdown
  // [上下文折叠：以下为会话中间协商过程摘要]
  • [user] 建议将杀手改为主角旧识...
  • [assistant] 已调整动机为同门之谊...
  // [以上协商已达成共识，请紧密围绕初始目标与最近指令继续推进]
  ```

### 4.3 上下文窗口不足治理与自愈降级规范
在多轮伴写与小窗口本地模型下，系统执行“模型感知动态预算 + 五级渐进退化 + 运行时异常自愈重试”。  
详细的预算切片数学模型、五级退化阶梯与纪元翻页机制，请参阅专门规范文档：  
👉 [**CONTEXT_WINDOW_GOVERNANCE.md**](./CONTEXT_WINDOW_GOVERNANCE.md)。

---

## 5. 会话历史治理与 DAG 分支架构

与传统线性对话流不同，虚构创作高度依赖“分支假设”与“平行推演”。Archilore 在 SQLite 中原生实现了 **DAG (有向无环图) 消息树** 与 **时间旅行**。

### 5.1 数据模型设计

```sql
-- 会话表
CREATE TABLE chat_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  node_id TEXT,                         -- 关联的大纲节点（可选）
  title TEXT NOT NULL DEFAULT '新灵感会话',
  session_type TEXT NOT NULL DEFAULT 'cowrite', -- cowrite | brainstorm | audit | polish
  active_message_id TEXT,               -- 当前激活分支的叶子节点指针
  context_summary TEXT NOT NULL DEFAULT '', -- 代谢后的高密度前情摘要
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- DAG 消息树表
CREATE TABLE chat_messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  parent_id TEXT,                       -- 指向父消息，支持树状分叉
  role TEXT NOT NULL,                   -- user | assistant | tool | system
  content TEXT NOT NULL,
  tool_calls TEXT,                      -- JSON 序列化工具调用信息
  tool_call_id TEXT,                    -- 关联的工具调用 ID
  tokens_count INTEGER NOT NULL DEFAULT 0,
  is_pruned INTEGER NOT NULL DEFAULT 0, -- 标记是否已执行结果剪枝
  metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
```

### 5.2 分支切换与时间旅行
- **分支分叉 (Branching)**: 创作者可以点击任意历史节点（如第 3 轮回复）发起新提问，新消息的 `parent_id` 直接指向该节点，自动派生出平行情节线，原有分支完全保留。
- **活跃分支切换 (`switchActiveBranch`)**: 切换 `chat_sessions.active_message_id` 指针，前端即时切换上下文树。
- **链路回溯 (`getActivePathMessages`)**: 从 `active_message_id` 沿 `parent_id` 反向向上递归回溯至根节点，生成无歧义的线性历史供给 Agent。

### 5.3 Tool Result 动态剪枝 (Tool Pruning)
大模型调用 `audit_lore` 或 `query_entities` 时，返回的 JSON 往往长达数百行。这些数据在当回合必不可少，但进入后续对话后会带来严重的 Token 膨胀。
- **策略**: 保留最近 2 轮内的工具输出；对 2 轮之前的 `role === 'tool'` 消息执行自动语义压缩：
  - 设定审计结果 $\rightarrow$ `[设定审计结论: 合规通过]` 或 `[设定审计: 发现 2 处冲突]`
  - 伏笔操作 $\rightarrow$ `[伏笔操作: 已埋下暗线/已回收]`
  - 角色提议 $\rightarrow$ `[角色提议: 已生成【夜枭】提议卡]`
- **收益**: 经实测，单会话多轮交互可累计节省 **70%~90%** 的工具冗余 Token。

---

## 6. 专用叙事工具体系 (Narrative Tool Suite)

所有工具均采用 `@earendil-works/pi-agent-core` 的 `AgentTool` 规范，配合 `@earendil-works/pi-ai` 的 `Type` 强类型定义，在本地主进程沙盒中安全运行。

### 6.1 工具清单

| 工具名 | 显示标签 | 功能职责 | 执行安全策略 |
|:---|:---|:---|:---|
| **`audit_lore`** | 世界观审计 | 对拟写入的正文片段核对 L0 公理与 L1 角色设定，拦截战力失衡与死者复生等冲突 | 只读查询，生成审计报告与修改建议 |
| **`record_foreshadowing`** | 伏笔确认 | 生成埋设或回收草案 | 不直接写入；创作者确认后才写入 `foreshadowing` |
| **`delete_outline_node`** | 删除确认 | 准备把章节或分卷移入回收站 | 不直接软删；创作者确认后才写入 `deleted_at` |
| **`propose_character`** | 角色提议卡 | 在会话中自动识别新登场人物，执行实体消歧，生成带 AI 绘图视觉锚点的提议草案 | **不直接写入角色库**，触发前端提议卡，经由创作者一键采纳 |
| **`evaluate_pacing`** | 节奏分析 | 分析当前场景的动作/对话/心理描写比例、感官丰富度与剧情张力 | 只读评估，输出雷达图指标与留白建议 |
| **`clean_de_ai`** | 祛 AI 味润色 | 检测并剔除“不难看出”、“宛如...一般”等公式化 AI 翻译腔，增强中文语感与白描质感 | 纯文本重写与差异对比 |

---

## 7. 实体提议卡模式与实体消歧 (Proposal Pattern)

### 7.1 为什么采用 Proposal Pattern？
在传统自动化 Agent 中，若允许 AI 在后台静默向数据库 `INSERT INTO characters`，极易因模型的**幻觉（Hallucination）**或**对白代称理解错误**，向项目注入大量垃圾数据（例如把“白发刺客”、“那汉子”、“李老头”分别建为三个独立角色）。

Archilore 实行 **创作者终审制 (Human-in-the-Loop)**：
1. Agent **只能提议**，不能擅自落盘。
2. 提议必须经过**实体消歧 (Entity Disambiguation)**。
3. 创作者通过前端弹出的交互式提议卡，核对、修改并一键采纳。

```
[Agent 在会话中识别出角色构想]
               │
               ▼
┌──────────────────────────────────────────────┐
│ 1. checkEntityDisambiguation 实体消歧检测      │
│    • 遍历 project 及 workspace 的全部角色库   │
│    • 严格比对 name 是否一致                   │
│    • 遍历解析 aliases (别名/绰号/尊号)        │
└──────────────────────────────────────────────┘
               │
       ┌───────┴───────┐
       ▼               ▼
   [命中已有实体]    [全新独立角色]
       │               │
       ▼               ▼
返回拒绝新建提示      构造结构化草案
引导直接复用实体      (含中英文生图 Visual Anchor)
                       │
                       ▼
             前端弹出【角色提议卡】
                       │
       ┌───────────────┴───────────────┐
       ▼                               ▼
   [创作者采纳]                    [创作者驳回/放弃]
       │                               │
       ▼                               ▼
调用 acceptCharacterProposal        丢弃草案，会话继续
原子化写入:
 • characters 表
 • knowledge_entities (L1 图谱)
 • relationships (初识关系网)
```

### 7.2 视觉生图锚点 (Visual Anchor Prompt)
提议卡强制要求包含标准的英文生图锚点提示词（`visualAnchorPrompt`），如：
```text
blind astrologer, young male, brass mechanical mask covering eyes, starry silk robes, holding an intricately carved silver astrolabe, atmospheric lighting, cinematic, 8k
```
该锚点自动与后续的 SD / ComfyUI / Midjourney 生图管道对齐，保证角色立绘风格长期一致。

---

## 8. 长期记忆代谢引擎 (Memory Metabolism)

长篇创作通常由数以百计的灵感小会话组成。会话一旦结束，零散的灵感必须被**消化、吸收、沉淀**为项目的长期记忆资产，这一过程即为**记忆代谢 (Metabolism)**。

### 8.1 代谢时机
- 创作者点击伴写面板的“沉淀会话记忆”按钮。
- 会话关联的大纲节点标记为“已完结”。
- 会话累积超过预设轮次阈值。

### 8.2 双轨代谢算法 (`metabolizeChatSession`)
```typescript
export async function metabolizeChatSession(sessionId: string): Promise<MetabolismResult>;
```
1. **主通道 (LLM 结构化提炼)**:
   - 使用系统提示词 `METABOLISM_SYSTEM_PROMPT`，驱动大模型提取 5 项元数据：
     - `summary`: 100~200 字高密度剧情推进摘要。
     - `keyEvents`: 核心事件列表。
     - `characterStateChanges`: 角色心境、负伤、境界状态变迁。
     - `relationshipChanges`: 人物间的好感度与阵营流转。
     - `plantedForeshadowing`: 伴写中无意埋下的潜在暗线。
2. **保底通道 (Rule-based Heuristic Fallback)**:
   - 若用户处于离线状态、API 额度耗尽或超时，自动切换至启发式规则：提取首轮诉求与最终产出进行文本摘要合成，确保本地主流程绝对不中断。

### 8.3 沉淀目标
- **L2 滚动摘要库 (`rolling_summaries`)**: 覆盖更新该章节的高密度事件快照。
- **大纲节点表 (`outline_nodes`)**: 更新 `ai_summary` 与 `summary_updated_at`。
- **伏笔库 (`foreshadowing`)**: 自动录入新发现的未解伏笔。
- **会话元数据 (`chat_sessions`)**: 回写 `context_summary`，作为下次打开该会话时的极简概括。

---

## 9. IPC 接口契约与通信协议

所有 Agent 与会话治理操作均通过 Electron 主进程强类型 IPC 网关对外暴露：

```typescript
// 会话生命周期与分支
chat:create-session             (options) => ChatSession
chat:get-session                (sessionId) => ChatSession | null
chat:list-sessions              (projectId, nodeId?) => ChatSession[]
chat:delete-session             (sessionId) => boolean
chat:append-message             (options) => ChatMessage
chat:get-active-path            (sessionId) => ChatMessage[]
chat:get-all-messages           (sessionId) => ChatMessage[]
chat:switch-branch              (sessionId, messageId) => boolean

// 优化与实体管理
chat:prune-tools                (sessionId, keepRecentTurns?) => { prunedCount, tokensSaved }
chat:accept-character-proposal  (projectId, proposal, workspaceId?) => Character
chat:metabolize                 (sessionId, provider?, modelId?) => MetabolismResult

// 实时流式伴写。chat:stream 的推送载荷是 CowriteStreamEvent，不是纯文本分片。
// chat:abort 调用正在跑的 Agent.abort()。暂停草稿写回同一条助手消息，续写不另插用户消息。
// 每回合另在本地 userData/logs/agent.ndjson 记一行，不含密钥。
agent:stream-chat-session       (sessionId, prompt, provider, modelId) => CowriteTurnResult
chat:accept-foreshadowing       (projectId, proposal) => { id }
chat:accept-outline-deletion    (projectId, nodeId) => { deleted, title }
```

---

## 10. 质量保障与自动化测试体系

本系统拥有严密的单元测试与类型系统保障：

1. **会话治理集成测试 (`tests/unit/chat-governance.test.ts`)**:
   - 会话与分支 CRUD 幂等性测试。
   - DAG 深度回溯与多重分支分叉测试。
   - Tool Pruning 压缩比与 Token 节约计算验证。
   - Attention Sinks 首尾锁定与中间折叠折叠率测试。
   - 实体同名与别名全覆盖消歧测试。
   - 角色提议卡原子化入库与知识图谱一致性测试。
   - 记忆代谢双轨降级与大纲回写测试。
2. **跨平台兼容环境隔离**:
   - 内置 SQLite 内存状态机模拟，彻底规避 Apple Silicon (arm64) 与 x86 Node 在不同 CI/本地开发环境下的底层 C++ 驱动架构冲突。
3. **TypeScript 零警告保障**:
   - `typecheck:node` 与 `typecheck:web` 全量无任何 `any` 侵蚀或编译隐患。

> 💡 更多 Agent 行为边界、历史非可协商约束与交互反模式，请查阅项目根目录宪章 [AGENTS.md](../AGENTS.md)。


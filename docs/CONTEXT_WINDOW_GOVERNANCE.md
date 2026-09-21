# Archilore AI Agent 上下文窗口不足治理与自愈降级规范

> **适用范围**：Archilore 伴写微内核 (`pi-agent`)、会话治理 (`chat-session`)、分层记忆 (`memory/index`) 与模型驱动调度层。  
> **核心目标**：在长篇宏大叙事（百万字级别）及多轮深度推演中，彻底根治**物理硬超限、注意力稀释 (Lost in the Middle)、生成空间挤压与工具调用膨胀**，确保本地优先（Local-First）创作心流的绝对稳定与零崩溃。

---

## 目录

1. [背景与问题本质剖析](#1-背景与问题本质剖析)
2. [总体治理架构蓝图](#2-总体治理架构蓝图)
3. [模型感知型动态预算切片模型 (Dynamic Budget Allocation)](#3-模型感知型动态预算切片模型-dynamic-budget-allocation)
4. [五级渐进式退化阶梯 (Graceful Degradation Ladder)](#4-五级渐进式退化阶梯-graceful-degradation-ladder)
5. [纪元翻页与长篇自动会话代谢 (Epoch Pagination)](#5-纪元翻页与长篇自动会话代谢-epoch-pagination)
6. [运行时异常拦截与闭环自愈重试 (Self-Healing Pipeline)](#6-运行时异常拦截与闭环自愈重试-self-healing-pipeline)
7. [创作者交互心流与无打扰感知 (Refactoring UI)](#7-创作者交互心流与无打扰感知-refactoring-ui)
8. [质量验证指标与测试基准](#8-质量验证指标与测试基准)

---

## 1. 背景与问题本质剖析

长篇虚构创作（网络小说连载、严肃文学、电影剧本）与传统问答式聊天（Chatbot）存在根本不同：
1. **输入极其庞大**：包含 L0 绝对公理、L1 庞大的人物关系网、L2 历史各卷章节的滚动前情、L3 现场出场角色和未回收伏笔，天然占据数千 Tokens。
2. **多轮推演高频分叉**：创作者往往围绕一个伏笔或情节分支推演 10~30 轮以上，中间夹杂多次 `audit_setting` 或 `propose_character` 等工具调用。
3. **模型窗口参差不齐**：创作者可能接入百万超长上下文的云端模型（如 GLM-5.3 1M、Gemini 1M），也可能在本地运行 4K~8K 窗口的私有化开源模型（如 Ollama / llama.cpp / vLLM）。

### 1.1 四大典型超限与退化场景

| 场景分类 | 诱发原因 | 现象与后果 | 治理核心策略 |
|:---|:---|:---|:---|
| **物理硬超限 (Hard Overflow)** | 本地小模型（4K/8K）或用户粘贴数万字大纲/章节，总 Token 超过 API 绝对上限 | 厂商端点返回 `context_length_exceeded` / 400 错误，生成直接熔断崩溃 | **严格硬预算约束 + 应急自动剪枝重试 (Self-Healing)** |
| **注意力稀释 (Lost in the Middle)** | 即使模型标称 128K 窗口，上下文夹杂大量无序中间对话，模型发生注意力弥散 | 出现“吃书”、战力崩溃、无视此前公理禁忌，输出套话或角色性格漂移 | **Attention Sinks 锚定 + 中间高密度折叠** |
| **生成空间挤压 (Completion Starvation)** | 输入上下文占满了 95% 以上的可用窗口，未留足模型补全配额 | 模型回复因达到 `max_tokens` 被腰斩（`finish_reason === 'length'`），输出残缺 | **动态预留生成缓冲区 (Generation Reserve)** |
| **工具结果堆叠 (Tool Call Sprawl)** | 审计与查询工具返回大量冗长 JSON，随着会话轮次滚动累加 | 单回合 Token 消耗翻倍，首字延迟 (TTFT) 极速恶化，API 账单失控 | **过期工具结果语义剪枝 (Tool Result Pruning)** |

---

## 2. 总体治理架构蓝图

Archilore 构建了贯穿整个 Agent 运行时生命周期的三道防线：

```mermaid
flowchart TB
    subgraph Layer1 ["第一道防线：事前模型感知与动态预算切片"]
        ModelDetector["模型元数据探测 (getModelContextWindow)"]
        ReserveCalc["生成缓冲区预留 (Reserve 1024~4096)"]
        SlicingEngine["P0~P5 分级动态预算分配器"]
    end

    subgraph Layer2 ["第二道防线：事中装配与五级渐进退化"]
        SinkEngine["Attention Sinks 动态组装器"]
        Ladder["五级渐进退化阶梯\n(工具强剪枝 ➔ 设定档案轻量化 ➔ 中间折叠 ➔ 滑动窗收缩 ➔ 前情截断)"]
        BudgetEnforcer["硬预算裁剪器 (Strict Budget Enforcer)"]
    end

    subgraph Layer3 ["第三道防线：事后容灾与闭环自愈重试"]
        StreamRunner["底层 LLM 流式调用 (streamSimple)"]
        ErrorCatcher["超限特征错误识别器 (isContextExceededError)"]
        EmergencyCompactor["应急极端压缩器 (砍除50%非必要上下文)"]
        AutoRetry["静默自动重试"]
    end

    subgraph MetabolismLayer ["长期治理：纪元翻页与会话代谢"]
        EpochTrigger["高水位 (>80%) 或长会话 (>20轮)"]
        MetabolismEngine["双轨记忆代谢 (metabolizeChatSession)"]
        DAGTree["DAG 消息树保存历史，开启全新 Epoch"]
    end

    ModelDetector --> ReserveCalc --> SlicingEngine
    SlicingEngine --> SinkEngine --> Ladder --> BudgetEnforcer
    BudgetEnforcer --> StreamRunner
    StreamRunner --> ErrorCatcher
    ErrorCatcher -- 触发超限 --> EmergencyCompactor --> AutoRetry --> StreamRunner
    StreamRunner --> EpochTrigger --> MetabolismEngine --> DAGTree
```

---

## 3. 模型感知型动态预算切片模型 (Dynamic Budget Allocation)

### 3.1 可用输入预算公式
系统不再使用写死的固定预算，而是根据当前激活模型的 `contextWindow` 进行动态自适应计算：

$$\text{SafeContextWindow} = \text{contextWindow} \parallel 8192$$

$$\text{GenerationReserve} = \min(4096, \max(1024, \lfloor \text{SafeContextWindow} \times 0.25 \rfloor))$$

$$\text{MaxInputBudget} = \min(\text{SafeContextWindow} - \text{GenerationReserve}, 32768)$$

> 💡 **防注意力发散软上限（MaxCap = 32768）**：  
> 即使在 1M 上下文模型（如 GLM-5.3 或 Gemini）下，单回合伴写也绝不无节制注入 10 万字以上的历史，避免大模型发生“迷失在中间”，同时将创作者每次点击的首字响应时间（TTFT）维持在毫秒级。

### 3.2 优先级切片策略 (Priority Slicing)

输入预算严格按照业务不可违背度划分为 6 个优先级阶梯：

```
┌──────────────────────────────────────────────────────────────┐
│ P0: 核心法则与指令 (System + L0 公理 + 本轮用户 Prompt)       │ 绝不裁剪
├──────────────────────────────────────────────────────────────┤
│ P1: 尾部活跃窗 (Tail Window: 最近 2 轮最新对白)               │ 优先保证连贯
├──────────────────────────────────────────────────────────────┤
│ P2: 在场网络 (L3 空间: 登场角色紧凑档案 + 场景地点)           │ 确保人设不崩
├──────────────────────────────────────────────────────────────┤
│ P3: 承上启下记忆 (L2 空间: 滚动前情提要 + 未回收伏笔)         │ 保证因果承接
├──────────────────────────────────────────────────────────────┤
│ P4: 历史协商折叠 (Middle Folding: 中间轮次共识备忘)           │ 压缩至 < 300t
├──────────────────────────────────────────────────────────────┤
│ P5: 宽泛知识图谱 (L1 空间: 关联实体图谱网)                    │ 弹性空间注入
└──────────────────────────────────────────────────────────────┘
```

| 优先级 | 切片名称 | 注入位置 | 默认分配比例 | 预算紧张时策略 |
|:---|:---|:---|:---|:---|
| **P0** | **不可违背核心** | System Prompt 头部 + User Prompt 尾部 | ~ 15% | 核心公理与最新指令**绝对不可裁剪** |
| **P1** | **尾部活跃窗** | Messages 活跃尾部 | ~ 35% | 保留最近 2 轮，超长对白按段落截短 |
| **P2** | **现场出场设定** | Messages Context 区段 | ~ 15% | 降级为单行紧凑模式（仅姓名+核心特质） |
| **P3** | **阶段滚动前情** | Messages Context 区段 | ~ 15% | 仅保留前一章节核心事件，省略全局背景 |
| **P4** | **中间协商备忘** | Messages[1] 折叠位置 | ~ 10% | 提取为 3 行高密度共识 Bullet Points |
| **P5** | **关联图谱实体** | Messages Context 区段 | ~ 10% | 超额直接丢弃，优先保障 P0~P3 |

---

## 4. 五级渐进式退化阶梯 (Graceful Degradation Ladder)

当实时测算的上下文 Token 总量超过分配的 `MaxInputBudget` 时，系统触发**五级由外向内的渐进退化**：

### 阶梯 1：工具调用强剪枝 (Aggressive Tool Pruning)
- 超过 2 轮的 `role === 'tool'` 消息，清空原始返回的大段 JSON。
- 替换为单行极简结论：
  - 设定审计 $\rightarrow$ `[设定审计: 合规通过]`
  - 角色提议 $\rightarrow$ `[角色提议: 已生成【李青云】提议卡]`
  - 伏笔记录 $\rightarrow$ `[伏笔操作: 已埋设暗线]`

### 阶梯 2：设定档案轻量化 (Profile Minification)
- **常规模式**：注入角色的 `name`、`role`、`summary`、`personality`、`appearance`、`motivation`。
- **紧凑降级模式**：
  ```text
  [紧凑设定]
  - 陆沉(剑客): 重伤濒死，持断尘残剑，沉稳决绝。
  - 顾清雪(医仙): 药王谷首徒，外冷内热，寻觅上古药引。
  ```
  仅保留核心身份与当场动机，节省 **60%~75%** 的实体 Token。

### 阶梯 3：中间历史高密度折叠 (Middle Folding Shrink)
- 将 `[1, -K]` 区间内的所有历史回合，压缩为固定不超过 5 行的共识备忘：
  ```markdown
  // [前情共识折叠]
  • 创作者确定地牢突围方案，主角需在子时前解开三绝阵。
  • 关键伏笔：狱卒已收受玉佩，答应在西门换班时留出半炷香空档。
  ```

### 阶梯 4：活跃滑动窗收缩 (Tail Window Squeeze)
- 将最近对话窗口由默认 4 轮平滑收缩至 2 轮。
- 若单轮对白异常庞大（例如粘贴了 3000 字正文），从尾部向前截取最新段落，并补充 `...[前文已省略，聚焦当前段落续写]` 标记。

### 阶梯 5：超长输入分块建议 (Chunking & Sliding Window)
- 若用户单次输入的 User Prompt 依然占据超过 80% 的总窗口：
  - 提示创作者分段提交，或在后台执行滑动窗口切片，优先推演当前聚焦点。

---

## 5. 纪元翻页与长篇自动会话代谢 (Epoch Pagination)

在数十万字的长篇伴写中，单一会话无限延展会造成 DAG 树臃肿。Archilore 实行 **“纪元翻页”**：

### 5.1 触发阈值
1. 单会话活跃路径深度超过 **20 轮交互**；
2. 会话累计 Token 持续超过安全预算的 **80%** 超过 3 轮；
3. 创作者手动点击伴写面板的 **[沉淀会话记忆]** 按钮。

### 5.2 翻页与代谢流程
1. **触发异步代谢**：调用 `metabolizeChatSession(sessionId)`，通过 LLM（或保底启发式规则）提炼 150 字阶段总结；
2. **回写大纲与会话摘要**：更新 `outline_nodes.ai_summary` 与 `chat_sessions.context_summary`；
3. **建立新纪元锚点 (Epoch Anchor)**：在当前 DAG 节点后追加一条系统生成的 `epoch_summary` 消息，作为下一个纪元的第 1 轮头部锚点；
4. **创作者完全无感**：旧历史完整保存在本地 SQLite 中，随时可点击分支切换时间旅行；新回合获得 100% 充裕的上下文空间。

---

## 6. 运行时异常拦截与闭环自愈重试 (Self-Healing Pipeline)

即使事前有预算防御，由于不同模型分词器（Tokenizer）算法差异（如 BPE、SentencePiece 对中文的膨胀率波动），仍可能偶发被云端 API 拒绝。

### 6.1 超限错误识别矩阵 (`isContextExceededError`)
系统在底层流式捕获中匹配主流厂商的错误模式：

```typescript
export function isContextExceededError(error: unknown): boolean {
  if (!error) return false;
  const errStr = (typeof error === 'string' ? error : (error as any).message || JSON.stringify(error)).toLowerCase();
  
  return (
    errStr.includes('context_length_exceeded') ||
    errStr.includes('maximum context length') ||
    errStr.includes('prompt is too long') ||
    errStr.includes('too many tokens') ||
    errStr.includes('context window') ||
    errStr.includes('exceeds the limit') ||
    errStr.includes('token limit exceeded')
  );
}
```

### 6.2 应急自愈重试管线 (Emergency Retry)
当捕获到该特征错误时，微内核**不报错打断用户**，立即进入自愈重试：
1. **启动应急压缩器 (`emergencyCompressContext`)**：
   - 立即剥离所有 L1 图谱实体与 L2 全局背景；
   - 截断历史，仅保留第 1 条 Head Anchor 与最后 1 条 User Prompt；
   - 将 Tail 对话内容按 50% 进行安全尾部截断。
2. **静默重发 (Silent Retry)**：
   - 使用压缩后的极简上下文重新发起 `agent.prompt()`；
   - 创作者界面仅感知为“轻微延迟响应”，界面不发生任何红字报错或流程崩溃。

---

## 7. 创作者交互心流与无打扰感知 (Refactoring UI)

遵循 `AGENTS.md` 第 3 节界面法则，**绝不弹出中断心流的模态弹窗 (No Modals)**：

1. **上下文健康指示点 (Context Health Indicator)**：
   - 在伴写面板底部发送栏右下侧放置 6px 极简状态指示圆点：
     - 🟢 **健康状态 (绿色，< 60%)**：无提示；
     - 🟡 **紧凑优化 (黄色，60% ~ 85%)**：鼠标悬停提示 `上下文较长，已自动启用高密度压缩`；
     - 🟠 **高载预警 (橙色，> 85%)**：鼠标悬停提示 `建议点击右上角沉淀记忆，开启新纪元`。
2. **操作就近与平滑降级**：
   - 当系统触发了自愈重试或中度折叠时，仅在回复气泡尾部附加浅灰色小标签：`[已开启高密度上下文优化]`，满足创作者的知情权，同时不干扰阅读。

---

## 8. 质量验证指标与测试基准

所有上下文窗口相关代码改造必须通过 `tests/unit/context-window.test.ts` 专项验证：

1. **动态预算划分单测**：针对 4K（本地模型）、8K、32K、128K、1M（旗舰模型）输入，输出配额与保留空间必须 100% 符合预期；
2. **硬截断边界单测**：向 `assembleAttentionSinksContext` 灌入 20 条大文本（总计 > 20000 tokens），指定 `maxTokensBudget = 3000`，断言装配结果必须 $\le 3000$ tokens；
3. **错误识别单测**：模拟 OpenAI、DeepSeek、智谱、Gemini 错误响应，`isContextExceededError` 必须准确识别；
4. **退化阶梯紧凑性单测**：验证角色档案紧凑降级模式下的 Token 压缩率 $\ge 50\%$。

---
*本文档为 Archilore 上下文治理的最高架构指引，由架构委员会制定并持续演进。*

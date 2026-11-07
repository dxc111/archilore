# Archilore 伴写服务

> 本文描述现行回合、工具与事件。上下文构成、预算与降级见 [AI_DESIGN.md](AI_DESIGN.md)；第三期落地后本文并入该文档。

本文描述当前 Rust / Rig 0.45 实现。服务入口在 `crates/archilore-agent`，工具在 `crates/archilore-narrative`，桌面命令在 `src-tauri`。界面通过 `window.api.chat` 调用，正文仍由作者决定是否插入。

## 回合路径

1. 适配层等待 `chat:stream` 监听注册完成，再调用 `chat_stream` 或 `chat_resume`。
2. 作品库解析会话、作品和 `activeNodeId`，加载当前分支。请求可带 `mode`、`selection`、`cursor`、`fallbackWindow`、`attachedLoreIds`；正文不再拼进作者的话，由后端按光标从已保存的本章正文读取。
3. 按模型窗口、预算档（`app_settings` 的 `ai.budgetTier`）和模式规划预算，由 `context/` 装配上下文包：system 前缀、真实对话历史、最后一条消息（设定卡、稿纸窗口、本轮任务）。
4. 使用对应厂商的 Rig 客户端运行同一套工具循环；次数按模式（续写 3、改写 2、对话 8、其余 4）。Anthropic 请求开启提示缓存，OpenAI 请求带作品 id 作为缓存键，Ollama 请求显式传 `num_ctx`。
5. 返回文本、工具、提议和终态；保存消息内容、分支及回合元数据，元数据的 `packet` 记录这一轮带上和没带上的材料。

命名厂商使用各自客户端；OpenAI 使用 Responses，自定义兼容端点使用 Chat Completions。OpenAI 在测连、普通生成和流式伴写中均设置 `store:false`。所有工具复用 `Arc<Library>`，模型等待期间不持有数据库锁。三个只读工具共享本轮查阅额度（约为输入预算的四分之一字数），用完后返回提示。模型档案标为不支持工具时，本轮不注册工具，改为更充分的预装。

## 当前工具

| 工具 | 行为 |
| --- | --- |
| `audit_lore` | 只读查询规则和人物，返回设定核对结果 |
| `propose_character` | 在这本书及其所属系列内按姓名/别名消歧，返回人物提议和视觉描述 |
| `propose_location` | 返回地点提议，不自动建立档案 |
| `propose_thread` | 返回线索埋设或回收确认草案；回收时指向已有线索 |
| `propose_entry` | 消歧后提议势力、物品、术语或力量体系，写入待确认清单 |
| `propose_state_change` | 提议某条设定从某一章起的状态变化，写入待确认清单 |
| `search_manuscript` | 检索当前章之前的正文段落 |
| `search_lore` | 按名字、别名或简介检索设定 |
| `get_state` | 查某条设定截至某章的状态与变化记录 |
| `get_lore` | 按名字、别名或 id 查一条人物或地点的完整档案 |
| `read_chapter` | 分页读取某章正文原文 |
| `get_outline` | 分页读取大纲：各卷与未分卷章节，或某一卷的章节 |
| `create_outline_node` | 创建大纲节点 |
| `update_outline_node` | 更新当前作品节点；遵守字段缺省/null/值的语义 |
| `delete_outline_node` | 返回删除确认，作者确认后移入回收站 |
| `batch_create_chapters` | 事务内批量创建章节，失败回滚 |

人物、地点与伏笔采纳通过单独命令进入作品库。人物采纳时再次消歧，人物与关系写入保持事务一致。模型返回和工具参数在 Rust 服务边界反序列化、校验，错误作为真实工具结果返回。

节奏评估、润色、起名、书名/章名、实体构想和提取是独立创作辅助命令，不把它们列为当前工具循环中已注册的工具。辅助服务由 `authoring.rs` 与叙事模块实现，包含离线回退和动态输出校验。

## 事件与失败

`chat:stream` 携带 `turnId`、`sessionId` 和事件类型。文本增量、工具开始/结束、提议、超限重试重置及终态由同一监听分发。

终态为 `completed`、`paused` 或 `error`。元数据记录厂商、模型、时长、用量、工具轨迹、省略项和脱敏错误。有部分正文时仍保留草稿，失败不标成用户取消。HTTP 401/429、流中断、非法工具参数与超限通过真实 Rig 请求链的本地夹具验证。

## 暂停、续写与退出

Tokio watch 信号可以唤醒首字前或流中的等待。暂停保存已有草稿；首字前暂停也保留可续写消息。续写更新原消息内容与元数据，保留消息 ID、parentId 和原分支，内部续写指令不作为可见用户消息插入。续写只带草稿末尾和最初的那条请求，不重发整段草稿。输出达到本轮上限时，消息同样标为已暂停，作者可以点继续写。

退出时等待回合草稿和编辑器保存。写入失败的草稿保留在内存中，后续操作可重试；主动永久删除会话后清理该会话的待保存项。相关行为见 `turn.rs` 与 `src/renderer/platform/desktop-lifecycle.ts`。

## 会话与记忆

`chat_sessions.active_message_id` 指向当前分支叶子，`chat_messages.parent_id` 形成消息树。请求只读取当前分支，两轮前的工具结果可以剪枝；剪枝不作用于其他分支。

切换或新建会话时，非生成状态下触发旧会话摘要；章节设置为 `finalized` 时触发章节摘要。整理与写回规则见 [AI_DESIGN.md](AI_DESIGN.md) 第 9 节。预算、降级与超限重试见 [AI_DESIGN.md](AI_DESIGN.md) 第 5–6 节。

## 回归入口

- `crates/archilore-agent/tests/turn_contracts.rs`：工具、暂停续写、错误、重试、退出和草稿；真实多轮历史、system 前缀不变、Anthropic 缓存标记、超长上限写回、续写只带末尾。
- `crates/archilore-agent/tests/packet_contracts.rs`：短篇、长篇、超长篇合成书的上下文包，确定性、降级与对话折叠。
- `tests/unit/cowrite-anchor.test.ts`：编辑器光标偏移与后端正文同一口径（与 Rust 共用 `tests/fixtures/prose-offset.json`）。
- `crates/archilore-narrative/tests/tool_contracts.rs`：实际工具处理器和 UTF-16 文本位置。
- `tests/unit/tauri-contracts.test.ts`：真实适配层的事件、命令与返回契约。
- 原生与真实厂商结果见 [MIGRATION-ACCEPTANCE.md](../MIGRATION-ACCEPTANCE.md)。

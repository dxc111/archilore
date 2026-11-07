# Archilore 记忆与摘要

> 本文描述现行记忆来源与写回。目标设计见 [AI_DESIGN.md](AI_DESIGN.md) 第 9 节；第二期落地后本文删除。

记忆由作品库现有档案、章节关联和摘要组成。代码位于 `crates/archilore-agent/src/memory.rs`、`context/` 与 `crates/archilore-library/src/memory.rs`；表结构见 `crates/archilore-library/src/schema.sql`。

## 当前数据来源

| 层次 | 来源与使用方式 |
| --- | --- |
| L0 规则 | 这本书已启用的 `axioms`，以及同系列其他书标为共享的规则，进入伴写 preamble |
| 文风 | 单本书用书上的文风；系列里的书用系列文风；人称始终按书保存 |
| L1 档案与关系 | 复用 `characters`、`locations`、`relationships`；按书及其系列的共享范围过滤 |
| L2 前情 | `rolling_summaries`：当前章之前的章摘要，最近 5 章用完整摘要，更早的用第一句；会话 `context_summary` 只是会话备忘，不作为前情 |
| L3 当前场景 | `activeNodeId` 对应的梗概、地点、时间、备注、章节人物绑定、正文提及，以及按光标读取的本章前后正文 |

正文提取的待确认称呼保存在 `pending_mentions`，不会自动创建人物。上下文带入的已确认伏笔来自作品库的伏笔记录。当前没有独立向量库，也没有阵营、物品、事件等通用实体数据库。

## 摘要触发

- 界面切换或新建会话时，在非生成状态下调用 `chat_metabolize` 保存旧会话摘要。
- `outline_update_node` 收到 `status: finalized` 后，在后台用作者最近使用的模型（`app_settings` 的 `ai.activeModel`）生成章节摘要，命令立即返回，完成后发出 `memory:updated` 事件。
- 回合内的对话折叠是确定性的，不写库。

会话只提取当前活跃分支的 user/assistant 消息。章节摘要只读取正文，排除备注。

## 提取与回退

有可用模型配置时，服务请求结构化 JSON，并用 Serde 校验以下内容：摘要、关键事件、人物状态变化、关系变化及伏笔候选。超长材料保留开头和较多的末尾，避免丢掉最近修正。

请求失败、配置缺失或结果无效时使用本地规则：会话保留首条诉求和末尾草稿摘要，章节保留正文末尾的紧凑片段。回退允许离线写作继续，不把启发式摘要当作模型审核通过。

## 写回边界

- 会话摘要只更新 `chat_sessions.context_summary`，不写章节摘要，避免讨论稿被当成正文前情。
- 章节摘要写入 `rolling_summaries` 与 `outline_nodes.ai_summary`，保留来源哈希和生成时间。
- 模型等待前后核对会话末尾或章节原文。原文已变化时舍弃过期结果，避免覆盖新的创作。
- 人物、关系和伏笔的提取结果只是候选，不自动写入确认档案；确认仍经过提议/采纳流程。
- 数据库访问都通过作品库具名函数，写回事务不包含模型等待。

## 进入后续伴写

有当前章节时，按阅读顺序带上它之前的章摘要，放进可缓存的 system 前缀；装不下的较早章节写进省略说明。前文总量很小时（短篇档），直接带前文全文。详见 [AI_DESIGN.md](AI_DESIGN.md) 第 3–6 节。

设定审计提供核对结果和建议，不自动把模型正文写入编辑器，也不保证识别所有冲突。多级摘要级联、自动回环改写与向量检索没有纳入当前完成声明。

## 验证

`authoring_contracts.rs` 验证摘要重开、离线回退和候选不建档；`turn_contracts.rs` 验证长会话与章节末尾事件确实进入模型请求；`library_contracts.rs` 验证章节关系和系列间隔离。完整设备结果见 [验收记录](../MIGRATION-ACCEPTANCE.md)。

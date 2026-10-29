# Archilore 记忆与摘要

记忆由作品库现有档案、章节关联和摘要组成。代码位于 `crates/archilore-agent/src/memory.rs`、`context.rs` 与 `crates/archilore-library/src/memory.rs`；数据库结构以库 crate 的追加迁移为准。

## 当前数据来源

| 层次 | 来源与使用方式 |
| --- | --- |
| L0 法则 | 当前作品和所属宇宙已启用的 `axioms`，进入伴写 preamble |
| 文风 | 宇宙文风档案，并保留单书人称选择 |
| L1 档案与关系 | 复用 `characters`、`locations`、`relationships`；按作品与宇宙过滤 |
| L2 前情 | `rolling_summaries`、会话 `context_summary` 和章节 `ai_summary` |
| L3 当前场景 | `activeNodeId` 对应的梗概、地点、时间、章节人物绑定及正文中的提及 ID |

正文提取的待确认称呼保存在 `pending_mentions`，不会自动创建人物。上下文带入的已确认伏笔来自作品库的伏笔记录。当前没有独立向量库，也没有阵营、物品、事件等通用实体数据库。

## 摘要触发

- 界面切换或新建会话时，在非生成状态下调用 `chat_metabolize` 保存旧会话摘要。
- `outline_update_node` 收到 `status: finalized` 后调用章节摘要服务。
- 普通回合结束也可把中间历史折叠保存为会话的上下文摘要；这不等同于结构化记忆提取。

会话只提取当前活跃分支的 user/assistant 消息。章节摘要只读取正文，排除备注。

## 提取与回退

有可用模型配置时，服务请求结构化 JSON，并用 Serde 校验以下内容：摘要、关键事件、人物状态变化、关系变化及伏笔候选。超长材料保留开头和较多的末尾，避免丢掉最近修正。

请求失败、配置缺失或结果无效时使用本地规则：会话保留首条诉求和末尾草稿摘要，章节保留正文末尾的紧凑片段。回退允许离线写作继续，不把启发式摘要当作模型审核通过。

## 写回边界

- 会话摘要更新 `chat_sessions.context_summary`；关联章节时，同时写回章节摘要。
- 章节摘要写入 `rolling_summaries` 与 `outline_nodes.ai_summary`，保留来源哈希和生成时间。
- 模型等待前后核对会话末尾或章节原文。原文已变化时舍弃过期结果，避免覆盖新的创作。
- 人物、关系和伏笔的提取结果只是候选，不自动写入确认档案；确认仍经过提议/采纳流程。
- 数据库访问都通过作品库具名函数，写回事务不包含模型等待。

## 进入后续伴写

有当前章节时，按大纲顺序选择它之前最近 5 个有摘要的节点。档案、前情和对话受同一预算约束；省略材料会返回说明。详见 [上下文预算](CONTEXT_WINDOW_GOVERNANCE.md)。

设定审计提供核对结果和建议，不自动把模型正文写入编辑器，也不保证识别所有冲突。多级摘要级联、自动回环改写与向量检索没有纳入当前完成声明。

## 验证

`authoring_contracts.rs` 验证摘要重开、离线回退和候选不建档；`turn_contracts.rs` 验证长会话与章节末尾事件确实进入模型请求；`migration_contracts.rs` 验证章节关系和跨宇宙隔离。完整设备结果见 [验收记录](../MIGRATION-ACCEPTANCE.md)。

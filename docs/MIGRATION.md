# Archilore：Electron → Tauri / Rust 迁移记录

对照基准为 `6758caa` 的 preload、IPC、服务和界面调用。现有 React / TipTap 界面保留，桌面入口为 Tauri 2，作品库和模型服务在 Rust。完成情况、归档方式与设备验证边界见 [验收记录](MIGRATION-ACCEPTANCE.md)。不迁移旧 Electron 用户目录，不包含正式发布。

## 运行路径

```
React / TipTap / Zustand
  → WindowApi（明确类型的 Tauri adapter）
  → 具名命令与权限（src-tauri）
  → Library / Blocks / Secrets / Models / Narrative / Agent
```

启动创建窗口；作品库通过共享 `Arc<Library>` 延后打开。界面不打开 SQLite，不发送 SQL。模型等待期间不持有数据库锁。旧 Electron、Drizzle 和 Pi 运行时不恢复。

## 桌面契约对照

| 旧入口 / 调用族 | 当前实现与验收要点 |
| --- | --- |
| series / project | Rust 具名 CRUD；书可不属于系列，可移入、移出系列；书与系列文风持久化；回收站过滤、恢复和永久删除 |
| outline | Serde 区分字段未提供、显式 null、实际值；章节换卷、移出分卷、分卷降级、排序；删除分卷级联子节点；批量创建事务 |
| content | 原子写入正文块；包含段落、TipTap JSON、备注和人物引用；加载与切章不保存占位内容；读取失败只重试读取，保存只重试已有草稿，退出前等待落盘；整章润色触发保存 |
| character / location / axiom / relationship | 设定属于一本书，`series` 范围只对同系列的书可见；姓名和别名消歧；角色采纳再次核对；人物与关系同一事务 |
| hook / foreshadow / mention | 伏笔提议先确认；章节埋设/回收关联；正文称呼进入待确认列表，不自动建立角色档案 |
| importTxtAnalyze / Execute | 原生选择返回路径数组或 null；中文 md 文件名；UTF-8 / UTF-16 / GB 编码识别；分卷分章；仅勾选候选建档 |
| export.start / onProgress | EPUB / TXT；导出前刷新正文保存；跳过空章和备注；保留段落、格式和特殊字符；返回真实路径与字数；进度含完成/失败 |
| vault（导出为文件夹） | 整库一个目录；选择目录、取消、打开目录、导出；角色字段完整；书名/章节名冲突不覆盖其他稿件 |
| byok | 密钥在系统钥匙串；配置文件只含默认模型/端点；连接测试使用选择的模型；模型列表缓存为数组，刷新接口为结果对象 |
| app / dialog | 真实版本和系统语言；文件选择、目录选择、多选、保存及取消；原生文件拖入；窗口拖拽权限 |
| chat / agent.generate / cancel / onStream | 同一 Rig 工具循环；先等待事件监听；文本/工具/提议/终态/错误完整；可唤醒取消；部分草稿持久化；续写原位更新消息 |
| authoring helpers | 人物、地点、规则、实体提取、起名、书名、章名、润色、节奏分析；服务边界校验动态模型输出；离线草案有明确标识 |
| sync | 加密同步仍未实现，不纳入本轮完成范围；配置/启动明确拒绝，不伪造成功 |

所有命令和事件名集中在 `src/shared/constants.ts`。`tests/unit/tauri-contracts.test.ts` 经过真实 adapter，核对返回形状、监听先后、取消、错误和命令/权限覆盖。没有整体 `as unknown as WindowApi` 断言。

## 密钥与模型

- macOS：keyring `apple-native`；Windows：`windows-native`；Linux：`sync-secret-service` + `crypto-rust`。Linux 需要可用的 Secret Service。密钥不写入源码、数据库、日志或快照。
- 模型和端点配置采用串行更新、临时文件同步后替换；配置损坏时报告错误，不用空值覆盖。
- OpenAI 使用 Rig Responses，显式 `store: false`；自定义端点保留 Chat Completions。DeepSeek、Groq、智谱、OpenRouter 使用 Rig 对应方言，Anthropic、Gemini、Ollama 使用各自原生客户端。
- 保留动态模型获取、噪点过滤和自定义输入。切换厂商读取保存的默认模型；同步列表不替换已选模型；重开会话恢复记录中的厂商和模型。
- 连接测试和模型列表有超时。服务错误保留 HTTP 状态和原因，隐藏密钥。真实请求只使用合成稿件。

OpenAI 的 Responses 路径和无服务端会话存储设置参考 [官方迁移说明](https://developers.openai.com/api/docs/guides/migrate-to-responses)。不以换模型绕过接口错误。

## 数据与导出

既有 Rust 库的前三条迁移保持不变，追加第 4 条迁移恢复章节人物关联、伏笔和 `rolling_summaries`。升级测试先创建 version 3 数据，再通过实际 `Library::open` 升级，核对作品、章节和摘要保留。没有重建或清空用户库。

正文路径由作品库解析；临时文件唯一化并同步后替换。EPUB 包含 mimetype、container、OPF、目录、扉页与章节 XHTML；HTML 白名单保留段落/标题/强调/引用/列表/换行/分隔线，过滤脚本和事件属性。TXT 与保管库输出纯正文。重名导出路径仅在冲突时加稳定 ID。

## 伴写与创作服务

共享 Rig 工具循环提供：`audit_lore`、`propose_character`、`propose_location`、`record_foreshadowing`、`get_outline`、`create_outline_node`、`update_outline_node`、`delete_outline_node`、`batch_create_chapters`。删除只出确认卡；人物、地点、伏笔先提议，未采纳不写入确认档案。

取消通过 Tokio watch 唤醒流等待，包括首字前停滞。退出等待正在写入的草稿；失败写入仍在内存中，可重试。明确删除会话后丢弃对应未保存草稿。续写保留原消息 ID、父节点和分支，更新内容与元数据；内部续写指令不作为用户消息持久化。流中断和 401/429 保持错误状态，不伪装成取消。

上下文含当前章节、关联人物与地点、时间、前文摘要、关系与伏笔，书或系列文风，以及单书人称。按 Rig 模型目录估算预算；未知模型用保守窗口。保留首条诉求、最近 4 条对话，折叠中间轮；当前分支两轮前的工具结果收成摘要。真正省略的材料记录在 omissions。超限且尚未输出/执行工具时最多缩减重试一次，避免重复可见正文或写操作。

L1 复用人物、地点、关系表；L2 结构化提取会话/章节摘要并写回，失败时用本地规则。候选人物、关系、伏笔仅保存为候选；摘要返回前核对原文版本，避免旧请求覆盖后来的创作。润色位置统一转换到 UTF-16，覆盖中文与 emoji。

## 验证命令

```sh
pnpm run typecheck
pnpm test
pnpm run build
pnpm test:e2e
cargo check -p archilore
cargo test -p archilore-library -p archilore-blocks -p archilore-secrets -p archilore-models -p archilore-narrative -p archilore-agent
pnpm exec tauri build --bundles app,dmg --no-sign -- --offline
```

Playwright 复用已安装 Chrome，测试真实 React / TipTap / adapter，IPC 对端为合成夹具；Rust 测试通过真实 Serde、作品库、Rig 和本地 HTTP/SSE 夹具，不另写业务实现。它们不能代替原生设备或真实厂商验收。

macOS 隔离验收通过 `ARCHILORE_DATA_DIR` 指向 `.tmp/migration-acceptance/data`。此变量隔离作品库和厂商元数据；钥匙串仍使用应用正常账户，WebView 的界面偏好仍归应用。不要把它当作整个系统用户环境的隔离。

Windows/Linux 实机、其他厂商真实请求、签名公证、移动端、自动更新、加密同步和旧 Electron 用户数据搬迁均不在本轮完成声明中。

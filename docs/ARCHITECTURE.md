# Archilore 系统架构

当前桌面由 Tauri 2、React 19 和 Rust 服务组成。作者在本机管理作品，模型请求从 Rust 直连所选端点。当前范围是小说、故事与连载；平台验收边界见 [MIGRATION-ACCEPTANCE.md](MIGRATION-ACCEPTANCE.md)。

## 调用路径

```text
React / TipTap / Zustand
  → WindowApi（src/renderer/types/desktop.d.ts）
  → Tauri adapter（src/renderer/platform/tauri-api.ts）
  → 具名命令与权限（src-tauri）
  → Rust 作品库、正文、模型、叙事与伴写服务
```

`src/shared/constants.ts` 分别集中 `TAURI_COMMANDS` 与 `DESKTOP_EVENTS`。请求使用具名命令，流式通知使用 `chat:stream`，退出保存使用 `app:before-exit`。命令登记、权限声明和调用契约由测试交叉检查。

Tauri 的 setup 不打开数据库。界面挂载后加载系列与全部书，首次命令通过 `src-tauri/src/host.rs` 创建共享 `Arc<Library>`。钥匙串、模型客户端和伴写工具在对应操作时使用；数据库锁不跨模型等待持有。

## 服务职责

| 模块 | 职责 |
| --- | --- |
| `src-tauri` | 窗口、原生文件/目录对话框、系统语言、应用版本、权限和命令入口 |
| `archilore-library` | 书、系列、大纲、档案、会话、摘要；共享范围和事务；导入与导出 |
| `archilore-blocks` | 章节 JSON 文件、正文文本处理、原子替换 |
| `archilore-secrets` | keyring 密钥、默认模型和端点元数据 |
| `archilore-models` | Rig 厂商客户端、模型列表/过滤、连接测试、预算与脱敏错误 |
| `archilore-narrative` | 注册的叙事工具、提议消歧、节奏和润色规则 |
| `archilore-agent` | 共用工具循环、上下文装配、流式取消、草稿和记忆提取 |

## 持久化

| 数据 | 存储与边界 |
| --- | --- |
| 系列、书、大纲、档案、会话与摘要 | SQLite；仅经过 `archilore-library` 具名函数和绑定参数 |
| 章节正文 | 作品目录下的 JSON 文件；路径由作品库解析；临时文件同步后替换 |
| API Key | 系统钥匙串；不写入 SQLite 或配置文件 |
| 默认模型与端点 | 数据目录的 `provider-meta.json`；不含密钥 |
| 主题、排版和选中状态 | 界面本地偏好，见 `ui.store.ts`、`session-resume.ts` |
| 导出为文件夹 | 作者点击导出时把整个作品库写成 Markdown / JSON；系列各占一个文件夹，单本书在顶层 |

表结构在 `crates/archilore-library/src/schema.sql`，打开库时作为唯一一条迁移执行。发布前直接修改它，不写升级迁移；发布后才追加。`projects.series_id` 可空（单本书）；`characters`、`locations`、`axioms` 的 `project_id` 必填，`scope` 取 `project` / `series`。

实体表包括 `series`、`projects`、`outline_nodes`、`characters`、`locations`、`axioms`、`relationships`、`plot_hooks`、`pending_mentions`，以及会话和摘要表。共享可见性由所属书的 `series_id` 推导（`lore.rs` 的 `VISIBLE_TO_PROJECT`）；单本书只看到自己的设定。`projects`、`outline_nodes` 使用 `deleted_at`；分卷删除级联子章节。

## 编辑与系统交互

加载期间编辑器只读，不产生保存；读取失败可重试读取。写入队列按章节保留失败草稿，退出和导出前等待保存。切章、AI 插入和整章润色保留正文、段落和备注。字数在保存成功后更新。

文件选择返回路径数组或 null，保存对话框返回路径或 null；取消属于正常结果。原生拖入通过 Tauri WebView 事件处理，窗口拖拽使用对应能力权限。它们的代码覆盖与原生验证结果分别记录。

EPUB/TXT 跳过空章与备注，保留正文字符和段落。EPUB 由 Rust 生成目录、元数据和章节 XHTML；导出为文件夹输出 Markdown 与 JSON。

## 模型、伴写与记忆

Rig 0.45 为命名厂商使用对应客户端；OpenAI 使用 Responses，自定义兼容端点使用 Chat Completions。模型列表支持远程获取、过滤与自定义输入，保留用户选择。密钥及请求边界见 [SECURITY.md](specs/SECURITY.md)。

伴写监听就绪后发送，文本、工具、提议与终态完整返回。取消通过 Tokio watch 唤醒；续写原位更新消息，保留 ID 和分支。人物、地点、伏笔先提议，删除先确认，草稿由作者插入正文。

每轮伴写由 `archilore-agent` 的上下文引擎装配：规则与文风、设定目录和前情放在可缓存的 system 前缀；对话作为真实多轮消息；相关设定卡、光标前后的正文和本轮任务放在最后一条消息。材料超出预算时整级精简并说明少了什么。摘要采用结构化模型提取和离线回退；候选设定不会自动进入档案。定稿章节在后台整理成摘要与短摘要，状态、线索和新设定的变化进入待确认清单，作者采纳后才写入。细节见 [伴写设计](specs/AI_DESIGN.md) 与 [伴写回合](specs/AGENT_SYSTEM.md)。

## 当前范围之外

移动端、加密同步、自动更新、图片生成、配音、印刷 PDF 和 FDX 均不作为当前已实现能力。后续安排见 [TODO.md](../TODO.md)，开发和打包见 [DEVELOPMENT.md](DEVELOPMENT.md)、[DEPLOYMENT.md](DEPLOYMENT.md)。

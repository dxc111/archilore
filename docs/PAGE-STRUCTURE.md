# Archilore 页面与组件

应用是一个 React 工作台，不使用 URL 路由切换作品。选择状态由 Zustand 管理，持久化数据通过 Tauri 命令进入 Rust 服务。

## 启动与工作台

1. `src-tauri/src/lib.rs` 创建窗口并登记系统插件和具名命令。
2. `src/renderer/main.tsx` 安装桌面 adapter、退出保存监听和主题，再挂载 React。
3. `App.tsx` 加载系列和书架上的全部书；首次命令才打开作品库。
4. 未打开作品时显示 `WelcomeHub`，提供继续写作和新作入口，不自动弹出设置。

| 区域 | 当前入口 | 状态 |
| --- | --- | --- |
| 书架 / 欢迎页 | `components/welcome/WelcomeHub.tsx` | `project.store`、`session-resume.ts` |
| 大纲与作品菜单 | `components/outline/OutlineSidebar.tsx` | `outline.store`、`project.store`、`series.store` |
| 正文和排版 | `components/editor/TipTapEditor.tsx`、`TypographyPopover.tsx` | `editor.store`、`ui.store` |
| 伴写及设定面板 | `components/agent/AgentPanel.tsx` | `agent.store`、档案相关 store |
| 底部保存状态与目标 | `components/common/StatusBar.tsx`、`DailyGoalPopover.tsx` | 编辑器、作品与 UI 状态 |
| 快捷搜索 | `components/common/CommandPalette.tsx` | Cmd/Ctrl+K |

上表的组件和 store 路径均相对 `src/renderer/`。左右面板由 `PanelResizer` 调宽，当前限值以 `ui.store.ts` 为准；专注模式可收起两侧面板。

## 编辑器保存

编辑器初始化和章节加载期间只读。加载不产生保存；读取失败显示“重试读取”。正文编辑、伴写插入和整章润色进入按章节归属的保存队列，保留备注。保存失败保留草稿，重试只提交已有草稿。

Cmd/Ctrl+S、退出和导出会刷新待保存内容。成功后更新章节字数和状态。正文、特殊字符与重开行为由真实 TipTap 浏览器测试和原生验收分别覆盖。

## 弹窗与辅助入口

| 功能 | 组件 / 目录 | 入口 |
| --- | --- | --- |
| 系列、文风与导出为文件夹 | `series/SeriesModal.tsx`、`agent/WritingStylePanel.tsx` | 作品菜单「加入系列 / 管理系列」、书架「系列」、伴写文风按钮 |
| 模型与密钥 | `settings/SettingsModal.tsx` | 状态栏、命令面板 |
| 新建、导入、回收站、书名 | `project/` | 欢迎页、作品菜单 |
| 故事向导 | `wizard/StoryWizardModal.tsx` | 欢迎页及作品菜单的草稿入口 |
| 人物、地点、提议与提取 | `character/`、`location/`、`agent/` | 伴写面板、章节待确认栏、图谱 |
| 润色和章节标题 | `editor/DeAiModal.tsx`、`ChapterTitleModal.tsx` | 编辑器工具栏 |
| 全书查找与替换 | `editor/ManuscriptSearchModal.tsx` | ⌘/Ctrl+Shift+F、大纲顶栏、命令面板 |
| 细纲总览 | `outline/OutlineBoardModal.tsx` | 大纲顶栏、命令面板 |
| 章节历史版本与对照 | `editor/ChapterSnapshotModal.tsx` | 编辑器「更多写作工具」、命令面板 |
| 只读对照分栏 | `editor/ReferencePane.tsx` | 编辑器「更多写作工具」、命令面板 |
| 随章状态时间线 | `common/LoreStateTimeline.tsx` | 人物工坊「随章状态」分页、设定条目编辑区 |
| 起名 | `naming/NamingForgeModal.tsx`、`InPlaceNameHelper.tsx` | 档案工坊、命令面板 |
| 关系图谱、伏笔、节奏 | `graph/`、`hooks/`、`pacing/` | 侧栏及命令入口 |
| EPUB/TXT 导出 | `export/ExportModal.tsx` | 作品菜单 |

大部分全局弹窗在 `App.tsx` 挂载，通过各自 store 控制显隐；编辑器内弹窗由编辑器挂载。对话框和浮层遵循 [组件交互规范](COMPONENT-GUIDELINES.md)，不能在启动时自动打开。

## 状态与桌面边界

Store 缓存作品、档案和会话，真实数据通过 `window.api` 加载或保存；`ui.store` 使用本地偏好存储。不要把 store 的内存缓存误认为作品的唯一持久化副本。

`src/renderer/types/desktop.d.ts` 定义 `WindowApi`。adapter 使用 `TAURI_COMMANDS` 调用具名命令，使用 `DESKTOP_EVENTS` 监听事件；原生文件拖入单独监听 WebView 拖放事件。请求命令与事件不能混用。

伴写流式状态、工具、提议、暂停和错误由 `agent.store` 分发到面板。人物/地点/伏笔确认独立执行；模型草稿停在面板，点击插入才更新编辑器。详见 [AI_DESIGN.md](specs/AI_DESIGN.md)。

## 验证入口

- `tests/unit/`：规则、store 与 adapter 契约。
- `tests/e2e/editor-loading.spec.ts`：真实编辑器加载、读取失败、保存、插入与润色。
- [MIGRATION-ACCEPTANCE.md](MIGRATION-ACCEPTANCE.md)：原生对话框、持久化、真实模型、导出及手势待验项。

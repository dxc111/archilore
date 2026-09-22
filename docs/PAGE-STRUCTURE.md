# Archilore（筑界）页面结构与组件层级

> 本文档描述 Archilore（筑界）Electron 桌面应用的页面结构、组件层级树、弹窗系统、状态管理以及进程间数据流。

---

## 1. 应用入口与路由

Archilore 是一个 **单窗口 Electron 应用**，不使用前端路由库（如 React Router）。整个界面由条件渲染驱动，通过 Zustand Store 中的状态标志决定当前展示哪个视图区域或弹窗。

### 启动链路

```
Electron Main Process
  └── src/main/index.ts            # 创建 BrowserWindow，注册 IPC 处理器
        └── loads preload script
              └── src/preload/index.ts   # contextBridge 暴露 window.api
                    └── loads renderer
                          └── src/renderer/index.html
                                └── src/renderer/main.tsx      # React 入口，createRoot 挂载
                                      └── src/renderer/App.tsx  # 根工作台组件
```

| 文件 | 职责 |
|------|------|
| [`src/main/index.ts`](src/main/index.ts) | Electron 主进程入口，创建 `BrowserWindow`，注册全部 IPC handler |
| [`src/preload/index.ts`](src/preload/index.ts) | Preload 脚本，通过 `contextBridge.exposeInMainWorld('api', ...)` 安全暴露 IPC 调用 |
| [`src/renderer/main.tsx`](src/renderer/main.tsx) | React 渲染进程入口，使用 `createRoot` 挂载 `<App />` 到 `#root` |
| [`src/renderer/App.tsx`](src/renderer/App.tsx) | 根工作台组件，管理三栏布局、弹窗层、状态初始化 |

### 初始化流程

`App.tsx` 在 `useEffect` 中按以下顺序完成冷启动：

```
fetchWorkspaces() → fetchProjects(activeWorkspaceId) → openProject(firstProject.id) → loadOutline(firstProject.id)
```

若用户没有任何作品，则展示 `WelcomeHub` 欢迎中心。

---

## 2. 主要视图区域说明

应用界面由 **三个核心视图区域** 和一个 **底部状态栏** 组成，采用 Flexbox 弹性布局。

```
┌─────────────────────────────────────────────────────────────────┐
│                    Electron BrowserWindow                       │
├──────────┬───────────────────────────────┬──────────────────────┤
│          │                               │                      │
│  大纲树   │        中央编辑器              │    Pi Agent 伴写     │
│  面板     │     TipTapEditor             │       面板           │
│          │   ┌─────────────────────┐     │                      │
│ Outline  │   │  正文编辑 / 欢迎中心  │     │   PiAgentPanel      │
│ Sidebar  │   │                     │     │                      │
│          │   └─────────────────────┘     │                      │
│ (可拖拽   │                               │  (可拖拽调宽          │
│  调宽)    │                               │   260~600px)         │
│ 200~480px│                               │                      │
├──────────┴───────────────────────────────┴──────────────────────┤
│                        StatusBar 状态栏                          │
└─────────────────────────────────────────────────────────────────┘
```

### 2.1 欢迎中心（WelcomeHub）

| 属性 | 说明 |
|------|------|
| 组件 | [`welcome/WelcomeHub.tsx`](src/renderer/components/welcome/WelcomeHub.tsx) |
| 显示条件 | `currentProject === null`（用户无已打开的作品时） |
| 职责 | 展示产品品牌、引导创建新作品或导入已有作品 |

### 2.2 IP 宇宙管理（WorkspaceModal）

| 属性 | 说明 |
|------|------|
| 组件 | [`workspace/WorkspaceModal.tsx`](src/renderer/components/workspace/WorkspaceModal.tsx) |
| 触发方式 | 大纲侧边栏中的工作区切换按钮 |
| 职责 | 管理 IP 宇宙（Workspace）：创建、切换、编辑、数据保险箱路径配置 |

### 2.3 故事向导（StoryWizardModal）

| 属性 | 说明 |
|------|------|
| 组件 | [`wizard/StoryWizardModal.tsx`](src/renderer/components/wizard/StoryWizardModal.tsx) |
| 职责 | 「一句话脑洞 → 世界观 → 大纲」三步创世向导，由 Pi Agent 驱动 |

### 2.4 主工作区三栏布局

当 `currentProject` 存在时，进入主创作界面：

| 区域 | 组件 | 宽度 | 功能 |
|------|------|------|------|
| 左侧栏 | [`outline/OutlineSidebar.tsx`](src/renderer/components/outline/OutlineSidebar.tsx) | 200–480px，默认 280px | 篇-卷-章-节四级大纲树，支持拖拽排序 |
| 中央区 | [`editor/TipTapEditor.tsx`](src/renderer/components/editor/TipTapEditor.tsx) | 自适应填充 | TipTap 富文本编辑器，支持打字机模式、聚焦模式 |
| 右侧栏 | [`agent/PiAgentPanel.tsx`](src/renderer/components/agent/PiAgentPanel.tsx) | 260–600px，默认 340px | Pi Agent 伴写助手对话面板 |

**面板调宽器**: [`common/PanelResizer.tsx`](src/renderer/components/common/PanelResizer.tsx) 提供左右面板的鼠标拖拽调宽能力，支持双击重置。

**专注模式 (Zen Mode)**: 快捷键 `⌘\` 可隐藏左右侧边栏进入专注写作模式，进入后右上角显示悬浮退出药丸。

### 2.5 底部状态栏

| 属性 | 说明 |
|------|------|
| 组件 | [`common/StatusBar.tsx`](src/renderer/components/common/StatusBar.tsx) |
| 职责 | 常驻底部，显示字数统计、今日目标进度、自动保存状态、AI 模型等信息 |

---

## 3. 组件层级树

以下为完整的组件层级结构，共计 **25 个 TSX 组件**：

```
App.tsx                                    # 根工作台组件
│
├── welcome/WelcomeHub.tsx                 # 欢迎中心（无作品时首屏）
├── workspace/WorkspaceModal.tsx           # IP 宇宙管理弹窗
├── wizard/StoryWizardModal.tsx            # 故事向导（一句话脑洞→世界观→大纲）
│
├── 主工作区布局（三栏 Flexbox）
│   ├── outline/OutlineSidebar.tsx         # 左侧大纲树面板（篇卷章节拖拽排序）
│   │
│   ├── editor/TipTapEditor.tsx            # 中央正文编辑器
│   │   ├── editor/TypographyPopover.tsx   #   排版浮窗（字体/字号/行距/缩进）
│   │   ├── editor/ChapterTitleModal.tsx   #   章节标题编辑弹窗
│   │   └── editor/DeAiModal.tsx           #   去 AI 味润色工具
│   │
│   └── agent/PiAgentPanel.tsx             # 右侧伴写面板
│
├── 全局弹窗层（由 Zustand UI Store 控制显隐）
│   ├── settings/SettingsModal.tsx         # 设置中心（BYOK 密钥/模型配置）
│   ├── export/ExportModal.tsx             # 导出引擎（TXT/DOCX/EPUB）
│   ├── graph/WorldGraphModal.tsx          # 世界观人物关系图谱（ReactFlow）
│   ├── pacing/PacingCurveModal.tsx        # 剧情节奏曲线可视化
│   ├── hooks/PlotHooksKanban.tsx          # 伏笔看板（埋坑/追踪/填坑）
│   ├── project/NewProjectModal.tsx        # 新建作品
│   ├── project/BookBrandingModal.tsx      # 作品封面与品牌工坊
│   ├── project/ImportTxtModal.tsx         # TXT 导入
│   └── project/RecycleBinModal.tsx        # 回收站
│
├── 公共组件
│   ├── common/ArchiloreLogo.tsx           # 品牌 Logo
│   ├── common/CommandPalette.tsx          # 命令面板 (⌘K)
│   ├── common/ConfirmPopover.tsx          # 就近确认气泡（替代系统 confirm）
│   ├── common/DailyGoalPopover.tsx        # 每日目标弹窗
│   ├── common/PanelResizer.tsx            # 面板拖拽调整器
│   ├── common/StatusBar.tsx               # 底部状态栏
│   └── common/Tooltip.tsx                 # 通用提示框
│
└── Toaster (sonner)                       # Toast 通知系统（右下角）
```

### 目录结构

所有组件位于 [`src/renderer/components/`](src/renderer/components) 下，按功能域分为 13 个子目录：

| 目录 | 组件数 | 职责域 |
|------|--------|--------|
| `agent/` | 1 | Pi Agent 伴写面板 |
| `common/` | 7 | 通用/公共组件 |
| `editor/` | 4 | TipTap 编辑器及其子浮窗 |
| `export/` | 1 | 导出引擎 |
| `graph/` | 1 | 世界观关系图谱 |
| `hooks/` | 1 | 伏笔看板 |
| `outline/` | 1 | 大纲树侧边栏 |
| `pacing/` | 1 | 节奏曲线分析 |
| `project/` | 4 | 作品管理（新建/封面/导入/回收站） |
| `settings/` | 1 | 设置中心 |
| `welcome/` | 1 | 欢迎中心 |
| `wizard/` | 1 | 故事创世向导 |
| `workspace/` | 1 | IP 宇宙管理 |

---

## 4. 弹窗与浮窗系统

Archilore 的弹窗系统基于 **声明式条件渲染**：所有弹窗组件在 `App.tsx` 中始终挂载，通过 Zustand Store 中的布尔状态控制显隐。

### 4.1 弹窗分层体系

```mermaid
graph TD
    A["z-50+: Toast 通知 (Toaster)"] --> B["z-50: 命令面板 (CommandPalette)"]
    B --> C["z-40: 专注模式退出药丸"]
    C --> D["z-30~40: 全局弹窗层 (Modal)"]
    D --> E["z-20: 编辑器浮窗 (Popover)"]
    E --> F["z-10: 确认气泡 (ConfirmPopover)"]
    F --> G["z-0: 主工作区三栏"]
```

### 4.2 弹窗清单

| 弹窗组件 | 触发方式 | 控制状态 | 层级 |
|----------|----------|----------|------|
| [`StoryWizardModal`](src/renderer/components/wizard/StoryWizardModal.tsx) | 欢迎中心 / 命令面板 | `project.store` | 全局 Modal |
| [`WorkspaceModal`](src/renderer/components/workspace/WorkspaceModal.tsx) | 侧边栏工作区按钮 | `workspace.store` | 全局 Modal |
| [`SettingsModal`](src/renderer/components/settings/SettingsModal.tsx) | 状态栏 / 命令面板 | `ui.store` | 全局 Modal |
| [`WorldGraphModal`](src/renderer/components/graph/WorldGraphModal.tsx) | 侧边栏 / 命令面板 | `ui.store` | 全局 Modal |
| [`PlotHooksKanban`](src/renderer/components/hooks/PlotHooksKanban.tsx) | 侧边栏 / 命令面板 | `hook.store` | 全局 Modal |
| [`PacingCurveModal`](src/renderer/components/pacing/PacingCurveModal.tsx) | 侧边栏 / 命令面板 | `pacing.store` | 全局 Modal |
| [`BookBrandingModal`](src/renderer/components/project/BookBrandingModal.tsx) | 侧边栏 / 命令面板 | `project.store` | 全局 Modal |
| [`NewProjectModal`](src/renderer/components/project/NewProjectModal.tsx) | 侧边栏 / 欢迎中心 | `project.store` | 全局 Modal |
| [`RecycleBinModal`](src/renderer/components/project/RecycleBinModal.tsx) | 侧边栏 / 命令面板 | `project.store` | 全局 Modal |
| [`ImportTxtModal`](src/renderer/components/project/ImportTxtModal.tsx) | 侧边栏 / 命令面板 | `project.store` | 全局 Modal |
| [`ExportModal`](src/renderer/components/export/ExportModal.tsx) | 命令面板 / 菜单 | `project.store` | 全局 Modal |
| [`CommandPalette`](src/renderer/components/common/CommandPalette.tsx) | `⌘K` 快捷键 | `ui.store` | 最高层 |

### 4.3 编辑器内浮窗

以下浮窗属于编辑器子组件，仅在编辑器激活时可用：

| 浮窗组件 | 职责 |
|----------|------|
| [`TypographyPopover`](src/renderer/components/editor/TypographyPopover.tsx) | 排版偏好设置（字体族、字号、行距、首行缩进、编辑器宽度） |
| [`ChapterTitleModal`](src/renderer/components/editor/ChapterTitleModal.tsx) | 章节标题编辑弹窗 |
| [`DeAiModal`](src/renderer/components/editor/DeAiModal.tsx) | 去 AI 味润色：AI 味检测 + 风格化改写 |

---

## 5. 状态管理层

Archilore 使用 **Zustand 5** 作为全局状态管理方案，共 10 个独立 Store，位于 [`src/renderer/stores/`](src/renderer/stores) 目录下。

### Store 一览

| Store 文件 | 导出 Hook | 职责 | 持久化 |
|------------|-----------|------|--------|
| [`agent.store.ts`](src/renderer/stores/agent.store.ts) | `useAgentStore` | AI 伴写会话状态：生成中标志、流式文本、审计违规项、对话消息历史、活跃模型 | ✗ |
| [`de-ai.store.ts`](src/renderer/stores/de-ai.store.ts) | `useDeAiStore` | 去 AI 味工具状态：检测结果、改写风格选项、改写进度 | ✗ |
| [`editor.store.ts`](src/renderer/stores/editor.store.ts) | `useEditorStore` | 编辑器核心状态：内容块列表、保存/加载状态、字数统计、每日目标、文本插入回调 | ✗ |
| [`hook.store.ts`](src/renderer/stores/hook.store.ts) | `useHookStore` | 伏笔管理：伏笔列表、面包屑追踪、填坑标记、看板显隐 | ✗ |
| [`outline.store.ts`](src/renderer/stores/outline.store.ts) | `useOutlineStore` | 大纲树状态：节点树结构、选中节点、展开状态、拖拽排序、CRUD 操作 | ✗ |
| [`pacing.store.ts`](src/renderer/stores/pacing.store.ts) | `usePacingStore` | 节奏分析：全书分析结果、章节评估数据、分析进度、弹窗显隐 | ✗ |
| [`project.store.ts`](src/renderer/stores/project.store.ts) | `useProjectStore` | 作品管理：作品列表、当前作品、CRUD、回收站、导入/导出、各弹窗显隐 | ✗ |
| [`toast.store.ts`](src/renderer/stores/toast.store.ts) | `useToastStore` | 提示通知状态：Toast 消息队列管理 | ✗ |
| [`ui.store.ts`](src/renderer/stores/ui.store.ts) | `useUIStore` | UI 布局状态：侧边栏折叠/宽度、专注模式、排版偏好（字体/字号/行距/主题）、命令面板 | ✓ |
| [`workspace.store.ts`](src/renderer/stores/workspace.store.ts) | `useWorkspaceStore` | IP 宇宙状态：工作区列表、活跃工作区、数据保险箱路径、弹窗显隐 | ✗ |

### Store 间依赖关系

```mermaid
graph LR
    WS["workspace.store"] --> PJ["project.store"]
    PJ --> OL["outline.store"]
    OL --> ED["editor.store"]
    PJ --> HK["hook.store"]
    PJ --> PC["pacing.store"]
    ED --> AG["agent.store"]
    ED --> DA["de-ai.store"]
    UI["ui.store"] -.- ED
    TS["toast.store"] -.- PJ
```

> **说明**: 实线箭头表示数据依赖方向（A → B 意为 A 的操作会触发 B 的加载），虚线表示松耦合通知关系。

---

## 6. 数据流

Archilore 遵循 Electron 标准安全模型，渲染进程通过 `contextBridge` 暴露的 `window.api` 对象与主进程通信，**禁止直接访问 Node.js API**。

### 6.1 IPC 通信架构

```mermaid
sequenceDiagram
    participant R as 渲染进程<br/>(React + Zustand)
    participant P as Preload 脚本<br/>(contextBridge)
    participant M as 主进程<br/>(IPC Handlers)
    participant S as 存储层<br/>(SQLite + Vault)
    participant A as Agent 引擎<br/>(Pi Agent Core)

    R->>P: window.api.project.list()
    P->>M: ipcRenderer.invoke('project:list')
    M->>S: database.query()
    S-->>M: 查询结果
    M-->>P: 返回数据
    P-->>R: Promise resolve

    R->>P: window.api.agent.generate(data)
    P->>M: ipcRenderer.invoke('agent:generate')
    M->>A: Pi Agent 生成
    A-->>M: 流式 chunk
    M-->>P: ipcRenderer.send('agent:stream', chunk)
    P-->>R: onStream callback
```

### 6.2 IPC 通道清单

`window.api` 通过 [`src/preload/index.ts`](src/preload/index.ts) 暴露以下命名空间：

| 命名空间 | IPC 通道前缀 | 职责 |
|----------|-------------|------|
| `api.workspace` | `workspace:*` | IP 宇宙 CRUD、数据保险箱路径管理、Vault 同步 |
| `api.project` | `project:*` | 作品 CRUD、回收站、TXT 导入 |
| `api.outline` | `outline:*` | 大纲节点 CRUD、移动排序、回收站 |
| `api.character` | `character:*` | 角色卡片 CRUD、搜索、作用域切换 |
| `api.relationship` | `relationship:*` | 角色关系 / 知识图谱关系查询 |
| `api.axiom` | `axiom:*` | 公理（Axiom）CRUD、作用域切换 |
| `api.content` | `content:*` | 内容块加载与保存 |
| `api.hook` | `hook:*` | 伏笔 CRUD、面包屑追踪、填坑标记 |
| `api.pacing` | `pacing:*` | 全书节奏分析、章节评估 |
| `api.deAi` | `deai:*` | 去 AI 味检测与改写 |
| `api.agent` | `agent:*` | Pi Agent 生成、审计、向导、流式回调 |
| `api.byok` | `byok:*` | BYOK 密钥管理、模型列表、连接测试 |
| `api.sync` | `sync:*` | 同步配置与状态 |
| `api.export` | `export:*` | 导出执行与进度回调 |
| `api.appSettings` | `app-settings:*` | 全局应用设置读写 |
| `api.app` | `app:*` | 应用版本、语言环境 |
| `api.dialog` | `dialog:*` | 原生文件对话框（打开/保存） |

### 6.3 主进程存储层

| 文件 | 职责 |
|------|------|
| [`src/main/storage/database.ts`](src/main/storage/database.ts) | Drizzle ORM + better-sqlite3 数据库操作封装 |
| [`src/main/storage/block-store.ts`](src/main/storage/block-store.ts) | 内容块存储（章节正文内容持久化） |
| [`src/main/storage/vault.ts`](src/main/storage/vault.ts) | 数据保险箱（Vault）：本地文件系统备份与同步 |
| [`src/main/storage/asset-cache.ts`](src/main/storage/asset-cache.ts) | 资源缓存管理 |
| [`src/main/storage/schema/`](src/main/storage/schema) | Drizzle 数据库表定义 |

### 6.4 端到端数据流示例

以「保存章节内容」为例：

```
用户编辑 → TipTapEditor 触发 onChange
  → useEditorStore.saveBlocks(projectId, nodeId, blocks)
    → window.api.content.saveBlocks(projectId, nodeId, blocks)
      → ipcRenderer.invoke('content:save-blocks', payload)
        → Main Process: IPC Handler
          → block-store.ts: 写入 SQLite
          → vault.ts: 同步写入 Vault 文件（若已配置）
            → 返回成功
              → Zustand 更新 lastSavedAt
                → StatusBar 显示「已保存」
```

---

## 7. 全局快捷键

| 快捷键 | 功能 | 控制组件 |
|--------|------|----------|
| `⌘\` | 切换专注模式（Zen Mode） | `App.tsx` → `useUIStore.toggleZenMode()` |
| `⌘⇧L` | 切换左侧大纲面板 | `App.tsx` → `useUIStore.toggleLeftSidebar()` |
| `⌘⇧R` | 切换右侧伴写面板 | `App.tsx` → `useUIStore.toggleRightSidebar()` |
| `⌘K` | 打开命令面板 | `CommandPalette.tsx` → `useUIStore.isCommandPaletteOpen` |

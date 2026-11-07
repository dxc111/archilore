# Archilore (筑界) — 组件开发、样式、依赖和无障碍规范

> 本文描述当前 React 界面的组件、桌面调用和交互规范。视觉规范见 [DESIGN.md](../DESIGN.md)，开发检查见 [DEVELOPMENT.md](DEVELOPMENT.md)。

---

## 1. 组件开发规范

### 1.1 React 组件基础

| 规范项 | 要求 |
|:---|:---|
| **组件类型** | 统一使用函数组件 + Hooks，严禁 Class 组件 |
| **文件扩展名** | 所有含 JSX 的文件使用 `.tsx` |
| **文件组织** | 一个文件一个组件（紧密关联的小组件可例外） |
| **Props 类型** | 使用 `interface` 定义 Props 类型 |
| **组件导出** | 每个组件文件提供命名导出 |

```typescript
// ✅ 推荐写法
interface OutlineSidebarProps {
  projectId: string;
  onNodeSelect: (nodeId: string) => void;
}

export function OutlineSidebar({ projectId, onNodeSelect }: OutlineSidebarProps) {
  // ...
}

// ❌ 禁止写法：Class 组件、any 类型
```

### 1.2 组件目录结构

```
src/renderer/components/
├── agent/          # AI 伴写面板与提议卡
├── character/      # 人物档案
├── common/         # 公共复用组件 (Logo, Tooltip, StatusBar, PanelResizer...)
├── editor/         # TipTap 正文编辑器与排版工具
├── export/         # 导出功能弹窗
├── graph/          # 世界观关系图谱可视化
├── hooks/          # 伏笔看板
├── location/       # 地点档案
├── naming/         # 起名工坊
├── outline/        # 篇卷大纲树
├── pacing/         # 剧情节奏曲线
├── project/        # 作品管理（新建、导入、回收站）
├── settings/       # 设置中心（BYOK 模型配置）
├── welcome/        # 欢迎中心
├── wizard/         # 故事向导
└── series/         # 系列管理与导出为文件夹
```

---

## 2. 状态管理规范 (Zustand)

### 2.1 Store 切片一览

| Store 文件 | Hook 名称 | 职责 | 数据去向 |
|:---|:---|:---|:---|
| `agent.store.ts` | `useAgentStore` | 会话和流式状态 | Rust 作品库保存会话，界面缓存当前分支 |
| `de-ai.store.ts` | `useDeAiStore` | 润色提议与采纳回调 | 临时状态，采纳后由编辑器保存 |
| `editor.store.ts` | `useEditorStore` | 正文缓存、待保存队列和字数 | Rust 正文文件；每日目标/字数使用本地偏好 |
| `hook.store.ts` | `useHookStore` | 伏笔状态 | Rust 作品库 |
| `outline.store.ts` | `useOutlineStore` | 大纲树与选中状态 | Rust 作品库，选中状态在界面 |
| `pacing.store.ts` | `usePacingStore` | 节奏分析结果 | 临时状态 |
| `project.store.ts` | `useProjectStore` | 作品与档案缓存 | Rust 作品库 |
| `toast.store.ts` | `useToastStore` | 提示通知队列 | 临时状态 |
| `ui.store.ts` | `useUIStore` | 主题、排版偏好、面板状态 | 本地偏好存储 |
| `series.store.ts` | `useSeriesStore` | 系列列表、书的系列归属、导出为文件夹 | Rust 作品库；当前书的系列以 `currentProject.seriesId` 为准，不另存“当前系列” |

### 2.2 命名规范

- Store 文件：`<domain>.store.ts`
- Hook 命名：`use<Domain>Store`
- Action 命名：动词开头，如 `setActiveNode`、`togglePanel`、`loadProjects`
- 异步数据通过 `window.api` 取回后写入 Store

---

## 3. IPC 通信规范

### 3.1 通道管理

- 请求名称集中在 `src/shared/constants.ts` 的 `TAURI_COMMANDS`，事件名称集中在 `DESKTOP_EVENTS`
- 界面通过 `window.api.*` 调用，类型定义在 `src/renderer/types/desktop.d.ts`
- Tauri 命令用 Serde 和服务校验参数，失败返回可读错误；监听注册完成后才发送流式请求

```typescript
// src/shared/constants.ts
export const TAURI_COMMANDS = {
  PROJECT_LIST: 'project_list',
  PROJECT_CREATE: 'project_create',
  CHAT_STREAM: 'chat_stream',
  // ...
} as const;
export const DESKTOP_EVENTS = { CHAT_STREAM: 'chat:stream', BEFORE_EXIT: 'app:before-exit' } as const;
```

### 3.2 数据流方向

```
界面
  ↓ window.api
Tauri 命令
  ↓ crates/archilore-library 的具名函数
SQLite
```

---

## 4. 组件交互规范

### 4.1 编辑器顶栏 (Editor Strip)

工具栏保留章节名、「格式」「排版」「伴写」「更多写作工具」。工具栏采用紧凑控件，空白正文和伴写空状态明确提供 AI 起草入口。格式、排版和更多菜单在窄窗口也必须可访问；字数和阅读时长收在状态栏或更多菜单，避免重复。

### 4.2 大纲树与就近操作 (Outline & Proximity Rule)

- 树节点保持充裕的上下呼吸空间（`py-2`）
- 激活节点：使用语义色 `--selection`，保证各稿纸主题下清楚可辨
- **就近操作原则**：删除操作必须紧靠条目右侧，通过 `ConfirmPopover` 就近确认
- 绝不让用户将鼠标横跨整个屏幕去寻找确认按钮

### 4.3 浮窗与弹窗闭环

所有 Popover 与 Modal **必须**：
- 绑定全局点击外部（Click Outside）或 Backdrop 遮罩点击事件
- 用户点击任意外部区域立即平滑关闭
- 复杂菜单采用 Portal 挂载至顶层 DOM，避免 z-index 穿透

### 4.4 底部状态栏 (Quiet Status Dock)

- 仅保留：作品/章节、今日目标进度（`DailyGoalPopover`）、自动保存提示、专注模式、命令搜索与设置
- 附注用 11px 系统字体、等宽数字；文字仍须可读

### 4.5 欢迎中心 (Welcome Hub)

- 聚焦两大核心动线：**[继续上次写作]** 与 **[开启新作品]**
- 新手说明介绍 AI 构思、协同完善、确认定稿；新建默认先描述想法，有作品后说明收起，可主动展开
- 高级设置与模型配置平滑折叠，不喧宾夺主
- **首屏绝对不自启任何弹窗**

---

## 5. 样式与 Tailwind 规范

### 5.1 色彩变量

颜色和尺寸以 [DESIGN.md](../DESIGN.md) 为准，组件不再维护第二份调色板。

| 用途 | 实现 |
| --- | --- |
| 主文本 / 副文本 | `--label` / `--label-secondary` |
| 画布 / 内容 / 浮层 | `--canvas` / `--content` / `--surface` |
| 主行动 / 浅选中背景 | `bg-accent` / `bg-accent/10` |
| 文字强调 | `text-accent-ink`（暗色有独立明度） |
| 人物 / 地点 / 世界设定 | `--character-ink` / `--world-ink` / `--story-ink`，配合文字名称 |

主题色与纸张使用共用 `AppearancePicker`；`useAppearance` 把偏好应用到文档根节点，Portal 内容必须继承同一套变量。不要在业务组件中硬编码默认蓝色，或用全局 `.bg-white` 覆盖来补偿纸张主题。

### 5.2 间距与行高

- 列表行高：`py-2`
- 按钮间隙：`gap-2` / `gap-3`
- 编辑器单行字符宽度：65~80 汉字以内
- 编辑器版心：`max-w-4xl`（禅模式 `max-w-3xl`）

### 5.3 z-index 分层管理

| 层级 | z-index 范围 | 用途 |
|:---|:---|:---|
| 基础布局 | `z-0` ~ `z-10` | 侧边栏、编辑器、面板 |
| 下拉菜单 | `z-20` ~ `z-30` | Popover、ContextMenu |
| 弹窗 | `z-40` ~ `z-50` | Modal、设置中心 |
| 顶层通知 | `z-50+` | Toast、全局提示 |

### 5.4 阴影与边框

- **优先使用背景色差**或**充裕留白**区分区域，避免边框超载
- 卡片悬浮使用柔和微阴影：`shadow-xs` / `shadow-sm`
- 禁用生硬粗边框

---

## 6. 无障碍规范

### 6.1 键盘导航

- 所有交互控件必须支持 Tab 键聚焦
- Modal 与 Popover 打开时使用 Focus Trap 锁定焦点
- Escape 键统一关闭最近的浮窗/弹窗

### 6.2 ARIA 标签

- 所有 Modal 使用 `role="dialog"` + `aria-modal="true"` + `aria-labelledby`
- 按内容选择语义：命令列表使用 `menu`，含表单和选择控件的浮窗使用 `dialog`，纯悬停说明使用 `tooltip`
- Icon-only 按钮必须提供 `aria-label`

### 6.3 焦点管理

- Modal 打开时焦点自动移至第一个可交互元素
- Modal 关闭后焦点回到触发按钮
- 大纲树支持方向键上下导航

---

## 7. 关键约束与禁区

> 以下规则提取自 `AGENTS.md` 历史约束清单与反模式黑名单，**不可违反**：

| 禁止项 | 正确做法 |
|:---|:---|
| ❌ 使用 `hidden 2xl:flex` 隐藏排版控件 | 使用 `TypographyPopover` 紧凑浮窗收纳 |
| ❌ Modal 在应用启动时自动弹出 | 首屏仅展示 WelcomeHub 核心动线 |
| ❌ Popover/Modal 点不掉 | 全部绑定 Click Outside / Backdrop 关闭 |
| ❌ 侧边栏 z-index 穿透遮挡下拉菜单 | 复杂菜单 Portal 挂载至顶层 DOM |
| ❌ 固定宽度面板导致内容截断 | 使用 `PanelResizer` 支持拖拽调整 |
| ❌ 删除确认远离操作目标 | `ConfirmPopover` 就近弹出确认 |
| ❌ 使用 `any` 类型 | 使用 `unknown` + 类型守卫 / Zod / TypeBox |
| ❌ 在界面里打开数据库或拼接 SQL | 查询放在 `archilore-library`，参数绑定 |
| ❌ 主色散布在每个控件上 | 每个视图仅一个 Primary CTA 使用当前主题色，默认 Iris 蓝 |

---

*本规范与 [AGENTS.md](../AGENTS.md) 最高宪章保持一致，任何修改须同步更新。*

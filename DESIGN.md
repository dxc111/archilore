# Archilore (筑界) — 设计规范总纲 (Design Specification)

> 当前视觉与交互规范。组件实现约束见 [COMPONENT-GUIDELINES.md](docs/COMPONENT-GUIDELINES.md)，产品范围见 [PROJECT-SPEC.md](docs/PROJECT-SPEC.md)。

---

## 目录

1. [品牌视觉理念与调性 (Brand Visual Identity)](#1-品牌视觉理念与调性-brand-visual-identity)
2. [核心设计哲学 (Core Design Philosophy)](#2-核心设计哲学-core-design-philosophy)
3. [色彩系统规范 (Color Palette)](#3-色彩系统规范-color-palette)
4. [界面布局与交互指引 (Component UX Rules)](#4-界面布局与交互指引-component-ux-rules)
5. [去极客化用语规范 (De-geekification Terminology)](#5-去极客化用语规范-de-geekification-terminology)

---

## 1. 品牌视觉理念与调性 (Brand Visual Identity)

### 1.1 品牌口号

```
筑世界之界，立虚构之规。
Architecting Worlds, Anchoring Lore.
```

### 1.2 品牌原型

Archilore 融合荣格心理学两大品牌原型：

| 原型 | 内涵 |
|:---|:---|
| **造物主 (The Creator)** | 崇尚原创表达，赋能创作者从虚无中构筑鲜活有机的世界与人物 |
| **智者/守门人 (The Sage & Lorekeeper)** | 冷峻、理性、博学，作为"设定守门人"时刻捍卫宇宙逻辑的自洽与历史真实感 |

### 1.3 品牌个性四维定义

| 维度 | 关键词 | 释义 |
|:---|:---|:---|
| **沉静克制** | Quiet & Focused | 恪守 *Refactoring UI* 黄金法则，杜绝浮夸边框与自启弹窗打扰 |
| **严密求真** | Rigorous & Coherent | 对战力逻辑与世界观公理拥有近乎强迫症的严谨度，拒绝胡编乱造 |
| **主权在手** | Sovereign & Honest | 零数据绑架、零平台剥削、真 BYOK 直连官方端点 |
| **现代工匠** | Refined Craftsmanship | Iris 理智蓝、四色护眼纸张、极简排版，具备人文质感 |

### 1.4 设计基准

> **核心使命**：为虚拟写作打造一个**宁静、克制、低认知负担、以注意力保护为最高优先级**的沉浸式创作工作台。对象是长篇小说、短篇故事、影视剧本与世界观设定。学术论文、学位论文和非虚构写作不进入界面与导出。  
> **设计基准**：写作时的窗口遵循 **Apple Human Interface Guidelines（macOS）** 的侧栏、工具栏和控件；层级、留白和主色克制同时遵循 **《Refactoring UI》**。

---

## 2. 核心设计哲学 (Core Design Philosophy)

文学创作是一项高度依赖"心流（Flow State）"的认知活动。界面每增加一个花哨的控件、一条刺眼的边框或一种闪烁的渐变，都会剥夺创作者极其珍贵的注意力。

### 五大黄金法则 (Five Golden Rules from Refactoring UI)

#### 2.1 层级重于大小 (Establish Hierarchy with Weight & Color, Not Just Size)

- 避免满屏大字或无差别的加粗文字；
- 主要标题采用深色高对比：`text-zinc-900 dark:text-zinc-100 font-semibold`；
- 次级信息使用温和的灰阶：`text-zinc-500 dark:text-zinc-400`，适度缩小字号 `text-xs` 或 `text-[13px]`；
- 元数据和提示信息保持极轻：`text-zinc-400 dark:text-zinc-500 text-[11px]`。

#### 2.2 给内容充分的呼吸空间 (Start with Too Much Whitespace)

- 绝不把界面塞满；
- 编辑器左右留足安全边距，单行字符宽度严格控制在 **65~80 汉字**以内，避免视线在过宽的屏幕上左右扫视产生疲倦；
- 侧边栏列表项目增加行高 `py-2`，按钮之间保持舒展的间距 `gap-3`、`gap-4`。

#### 2.3 告别边框超载 (Think Outside the Box — Avoid Border Overload)

- 杜绝"盒子套盒子套微边框"；
- 区块区分优先采用**背景浅色差（Background Tints）**或**充裕留白**，而非每处都画 1px 细线；
- 卡片仅在需要表达悬浮可点击时使用极轻微的弥散阴影 `shadow-xs` / `shadow-sm`，消除生硬深边框。

#### 2.4 主色克制原则 (Reserve Accent Colors for Primary Actions)

- 每一个视图中，有且仅有**一个主行动点 (Primary CTA)** 使用提色；
- 严禁将主色（Iris 智瞳蓝 `#5671CB`）散布在每一个图标、每一个标签、每一个卡片边框上；
- 次要按钮一律使用温和的中性灰（Neutral Gray）或无边框幽灵键（Ghost Button）。

#### 2.5 渐进式呈现 (Progressive Disclosure — Hide Complexity Until Needed)

- 默认只展示 80% 时间所需的核心功能（写正文、翻章节、看字数）；
- 20% 的高级分析工具（去 AI 味、剧情图谱、伏笔分析、心流测算）收敛于简洁的二级菜单或划词浮动工具栏中，随需唤出，不常驻抢镜。

---

## 3. 色彩系统规范 (Color Palette)

### 3.1 画布基底与四色纸张模式 (Surface Tones & Paper Presets)

| 模式 | 全局底色 | 稿纸编辑区 | 侧边栏背景 | 说明 |
|:---|:---|:---|:---|:---|
| **纸张亮色 (Light Canvas)** | `#FAFAFA` | `#FFFFFF` | `#F4F4F5` | 极浅暖冷灰，消除刺眼纯白反光 |
| **暗夜沉浸 (Dark Canvas)** | `#121214` | `#18181B` | `#141416` | 柔和墨黑，非刺眼纯黑；深邃墨砚色 |
| **豆沙绿护眼 (Eye-Care Sage)** | — | `#E8F0E6` | — | 减缓长时间码字视疲劳；文本对比色为深墨绿与冷灰阶 |
| **羊皮纸经典 (Classic Parchment)** | — | `#FBF8F1` | — | 复古书卷暖调；文本对比色为深棕褐与暖木灰 |

### 3.2 文字层次色 (Text Hierarchy)

| 层级 | 用途 | 亮色模式 | 暗色模式 |
|:---|:---|:---|:---|
| **Primary Text** | 正文与主要操作 | `#18181B` | `#F4F4F5` |
| **Secondary Text** | 副标题与说明 | `#71717A` | `#A1A1AA` |
| **Muted Text** | 字数统计与快捷键提示 | `#A1A1AA` | `#71717A` |

### 3.3 提色与状态色 (Accents & Semantics)

| 名称 | 色值 | 用途与约束 |
|:---|:---|:---|
| **核心提色 — Iris 理智蓝** | `#5671CB` | 沉静典雅，**仅用于唯一核心按钮与选中指示器**，年轻活泼，杜绝艳俗渐变 |
| **存盘就绪 (Saved Status)** | `#10B981` | 温和翠绿，表示存盘成功 |
| **预警提醒 (Gentle Warning)** | `#F59E0B` | 温润暖橙，用于温和预警 |

---

## 4. 界面布局与交互指引 (Component UX Rules)

### 4.1 编辑器顶栏与排版浮窗 (Editor Strip & Typography Popover)

保持干净通透：

| 位置 | 内容 |
|:---|:---|
| **左侧** | 章节名称（13px 加粗）+ 字数（三级文字色） |
| **中间** | 格式分段控件（粗体、斜体、标题、引用）与 `[排版]` 次按钮 |
| **右侧 — 主操作** | `[伴写]`，唯一填充色按钮，Iris `#5671CB` |
| **右侧 — 辅助操作** | `[核对]` 与 `[润色辅助 ▾]`，灰底次按钮 |

顶栏按自身宽度收纳，不看窗口断点。变窄时先收起场景、排版附注、章节标签和字数，再收改名；伴写和排版入口留到最后。标题在剩余空间里截断。

> **硬性约束**：严禁使用 `hidden 2xl:flex` 隐藏排版工具，保障 13~16 寸普通笔记本体验。

### 4.2 大纲树与就近操作 (Outline & Proximity Action)

保证纵向视野：

- 目录是 macOS 源列表：行高约 28px，左右内收，圆角 6px；
- 当前章节用稿纸色整行托出，字保持深色。悬停只加一层很浅的填充，不用左边色条，也不铺蓝底；
- **就近操作原则 (Proximity Rule)**：章节与分卷删除操作**必须**紧靠条目右侧微菜单唤出就近确认气泡 `ConfirmPopover`，绝不让用户将鼠标横跨整个屏幕去寻找确认按钮。

### 4.3 浮窗与弹窗闭环 (Dismissible Popovers & Modals)

所有浮动气泡（Popover）与弹窗（Modal）：

- **必须**绑定全局点击外部（Click Outside）或 Backdrop 遮罩点击事件；
- 用户点击任意外部区域**必须**立即平滑关闭，彻底消除无法关掉的残留视窗。

### 4.4 底部状态栏 (Quiet Status Dock)

极静原则：

- 仅保留当前章节字数、今日目标进度（点击唤出微弹窗 `DailyGoalPopover`）、自动存盘提示与伴写开关；
- 高度 28px，11px 系统字体，数字用等宽数字。底栏与侧栏同色，进度条是这里唯一的提色。

### 4.5 窗口材料 (macOS)

写正文时，窗口分成三层，稿纸始终最亮：

| 层 | 作用 | 默认亮色 |
|:---|:---|:---|
| 侧栏 / 底栏 | 目录与状态 | `#ECECEF` |
| 伴写栏 | 检查器 | `#F2F2F6` |
| 稿纸 | 正文 | `#FFFFFF` |

羊皮纸、豆沙绿和墨砚黑只改这三层的颜色，不改结构。控件用系统语义：主按钮填充 Iris、次按钮用控制色填充、工具栏图标无边框、菜单悬停整行变为 Iris 白字。界面字号以 13px 为正文，11px 为附注。

### 4.6 欢迎中心 (Welcome Hub)

降低新手门槛：

- 首次使用时，主按钮是 **[开始新作品]**，说明可直接写作，无需配置 AI。有上次章节时，唯一主按钮是 **[继续写作]**，新建和导入放在次一级；
- AI 构思收在新建里面，提前说明生成设定、人物和章节梗概，正文留空；预览中勾选后才创建作品。当前模型始终可见，选择控件折叠；配置入口定位到当前服务商，返回时保留选择和构思；
- 首屏**绝对不自启**任何弹窗，语言亲切通俗，彻底告别极客词汇。

---

## 5. 去极客化用语规范 (De-geekification Terminology)

> 面向创作者心智沟通，拒绝工程黑话。官方宣传、界面文案与引导文字中，一律使用右列创作者友好表达。

| ❌ 极客术语 | ✅ 创作者友好表达 | 说明 |
|:---|:---|:---|
| 滚动摘要抽取 | **前情提要代谢** | 描述 L2 Rolling Summaries 的自动压缩过程 |
| AI Agent 微内核 | **创作工作台** | 产品的顶层定位描述 |
| L0 公理嵌入 | **世界观铁律** | 描述 L0 Axioms 层绝对不可违背规则 |
| 宇宙公理 | **世界观设定** | 面向创作者的通俗化用语 |
| 微内核 | **工作台引擎** | 避免操作系统级技术概念 |
| Attention Sinks | **智能记忆聚焦** | Token 优化技术的通俗化描述 |
| Proposal Pattern | **提议卡** / **审稿模式** | AI 推演结果经创作者审批的交互模式 |
| BYOK | **自备密钥** / **用你自己的 Key** | 首次出现可并列，后续简称"自备密钥" |

> **原则**：首屏引导、欢迎中心与帮助文档中，避免出现任何让非技术背景创作者感到困惑的术语。技术文档与开发者指南中可保留原始术语，但须附注通俗别名。

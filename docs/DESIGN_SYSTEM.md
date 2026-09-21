# Archilore (筑界) — UI/UX 设计规范 (Design System)

> **设计基准**：基于 **Steve Schoger & Adam Wathan《Refactoring UI》** 核心设计法则。  
> **核心使命**：为严肃文学、网文长篇与剧本创作者打造一个**宁静、克制、低认知负担、以注意力保护为最高优先级**的沉浸式创作工作台。

---

## 1. 核心设计哲学 (Core Philosophy: Writer-First)

文学创作是一项高度依赖“心流（Flow State）”的认知活动。界面每增加一个花哨的控件、一条刺眼的边框或一种闪烁的渐变，都会剥夺创作者极其珍贵的注意力。

### 五大黄金法则 (Five Golden Rules from Refactoring UI)

1. **层级重于大小 (Establish Hierarchy with Weight & Color, Not Just Size)**
   - 避免满屏大字或无差别的加粗文字；
   - 主要标题采用深色高对比（`text-zinc-900 dark:text-zinc-100 font-semibold`）；
   - 次级信息使用温和的灰阶（`text-zinc-500 dark:text-zinc-400`）和适度缩小的字号（`text-xs` 或 `text-[13px]`）；
   - 元数据和提示信息保持极轻（`text-zinc-400 dark:text-zinc-500 text-[11px]`）。

2. **给内容充分的呼吸空间 (Start with Too Much Whitespace)**
   - 绝不把界面塞满；
   - 编辑器左右留足安全边距，单行字符宽度严格控制在 65~80 汉字以内，避免视线在过宽的屏幕上左右扫视产生疲倦；
   - 侧边栏列表项目增加行高（`py-2`），按钮之间保持舒展的间距（`gap-3`、`gap-4`）。

3. **告别边框超载 (Think Outside the Box — Avoid Border Overload)**
   - 杜绝“盒子套盒子套微边框”；
   - 区块区分优先采用**背景浅色差（Background Tints）**或**充裕留白**，而非每处都画 1px 细线；
   - 卡片仅在需要表达悬浮可点击时使用极轻微的弥散阴影（`shadow-xs` / `shadow-sm`），消除生硬深边框。

4. **主色克制原则 (Reserve Accent Colors for Primary Actions)**
   - 每一个视图中，有且仅有一个主行动点（Primary CTA）使用提色；
   - 严禁将主色（Iris 智瞳蓝 `#5671CB`）散布在每一个图标、每一个标签、每一个卡片边框上；
   - 次要按钮一律使用温和的中性灰（Neutral Gray）或无边框幽灵键（Ghost Button）。

5. **渐进式呈现 (Progressive Disclosure — Hide Complexity Until Needed)**
   - 默认只展示 80% 时间所需的核心功能（写正文、翻章节、看字数）；
   - 20% 的高级分析工具（去AI味、剧情图谱、伏笔分析、心流测算）收敛于简洁的二级菜单或划词浮动工具栏中，随需唤出，不常驻抢镜。

---

## 2. 色彩系统规范 (Color Palette)

### 2.1 画布基底与四色纸张模式 (Surface Tones & Paper Presets)
- **纸张亮色模式 (Light Canvas)**：
  - 全局底色：`#FAFAFA` (极浅暖冷灰，消除刺眼纯白反光)
  - 稿纸编辑区：`#FFFFFF` (纯净纸张面)
  - 侧边栏背景：`#F4F4F5` (柔和低反差分隔)
- **暗夜沉浸模式 (Dark Canvas)**：
  - 全局底色：`#121214` (柔和墨黑，非刺眼纯黑)
  - 稿纸编辑区：`#18181B` (深邃墨砚色)
  - 侧边栏背景：`#141416` (层次递进)
- **豆沙绿护眼模式 (Eye-Care Sage)**：
  - 稿纸底色：`#E8F0E6` (减缓长时间码字视疲劳)
  - 文本对比色：深墨绿与冷灰阶
- **羊皮纸经典模式 (Classic Parchment)**：
  - 稿纸底色：`#FBF8F1` (复古书卷暖调)
  - 文本对比色：深棕褐与暖木灰

### 2.2 文字层次色 (Text Hierarchy)
- **Primary Text (正文与主要操作)**：`#18181B` (暗色下 `#F4F4F5`)
- **Secondary Text (副标题与说明)**：`#71717A` (暗色下 `#A1A1AA`)
- **Muted Text (字数统计与快捷键提示)**：`#A1A1AA` (暗色下 `#71717A`)

### 2.3 提色与状态色 (Accents & Semantics)
- **核心提色 (Primary Accent)**：`#5671CB` (沉静典雅的 Iris 理智蓝，仅用于唯一核心按钮与选中指示器，年轻活泼，杜绝艳俗渐变)
- **存盘就绪 (Saved Status)**：`#10B981` (温和翠绿)
- **预警提醒 (Gentle Warning)**：`#F59E0B` (温润暖橙)

---

## 3. 核心界面布局与交互指引 (Component UX Rules)

### 3.1 编辑器顶栏与排版浮窗 (Editor Strip & Typography)
- 保持干净通透：
  - 左侧：章节名称（大字号无边框直接可读）+ 字数（浅灰）；
  - 中间：沉浸排版入口 `[Aa 排版]`，唤出轻量浮窗（`TypographyPopover`），包含字号无级微调、宋体/黑体/楷体/仿宋切换、行距与首行缩进切换；
  - 严禁使用 `hidden 2xl:flex` 隐藏排版工具，保障 13~16 寸普通笔记本体验；
  - 右侧：
    - 主操作：`[✨ AI 伴写]`（主提色按键）；
    - 辅助操作：`[润色与辅助 ▾]`（下拉集成去 AI 味、伏笔暗线看板、爽点心流雷达）；
    - 常用图标：导出、专注模式、历史版本。

### 3.2 大纲树与就近操作 (Outline & Proximity Action)
- 保证纵向视野：
  - 树节点保持充裕的上下呼吸空间（`py-2`）；
  - 激活节点采用温润的淡灰底色（`bg-zinc-200/60 dark:bg-zinc-800/60`）搭配深色文本，不再使用粗暴的艳色光带；
  - **就近操作原则 (Proximity Rule)**：章节与分卷删除操作必须紧靠条目右侧微菜单唤出就近确认气泡（`ConfirmPopover`），绝不让用户将鼠标横跨整个屏幕去寻找确认按钮。

### 3.3 浮窗与弹窗闭环 (Dismissible Popovers & Modals)
- 所有浮动气泡（Popover）与弹窗（Modal）：
  - 必须绑定全局点击外部（Click Outside）或 Backdrop 遮罩点击事件；
  - 用户点击任意外部区域必须立即平滑关闭，彻底消除无法关掉的残留视窗。

### 3.4 底部状态栏 (Quiet Status Dock)
- 极静原则：
  - 仅保留当前章节字数、今日目标进度（点击唤出微弹窗 `DailyGoalPopover`）、自动存盘提示与伴写开关；
  - 字体统一为微型等宽中性色，让作者在沉浸写作时完全感受不到底栏的存在。

### 3.5 欢迎中心 (Welcome Hub)
- 降低新手门槛：
  - 聚焦两大核心动线：**[继续上次写作]** 与 **[开启新作品]**；
  - 脑洞起草直接输入文字即可生成，复杂的模型与服务商选择折叠为可选的高级设置；
  - 首屏绝对不自启任何弹窗，语言亲切通俗，彻底告别“微内核”、“宇宙公理”等极客词汇。


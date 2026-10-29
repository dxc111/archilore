# AGENTS.md — Archilore (筑界) Agent 协作宪章与开发指引

> **适用对象**：所有参与 Archilore 需求理解、架构设计、代码开发、UI/UX 审查与重构的 AI Agent 及人类工程师。  
> **核心地位**：本文档是 Archilore 代码库的**最高工程宪章与行为准则**。任何代码提交、架构调整与界面修改，均须严格遵从本文档所列约束与规范。

---

## 目录

1. [项目愿景与定位](#1-项目愿景与定位)
2. [不可违背的历史约束清单 (Non-Negotiable Constraints)](#2-不可违背的历史约束清单-non-negotiable-constraints)
3. [UI/UX 与创作者交互法则 (Refactoring UI)](#3-uiux-与创作者交互法则-refactoring-ui)
4. [双层空间与文风体系](#4-双层空间与文风体系)
5. [AI Agent 微内核与叙事工具链](#5-ai-agent-微内核与叙事工具链)
6. [数据持久层](#6-数据持久层)
7. [技术栈与代码质量守则](#7-技术栈与代码质量守则)
8. [反模式与历史陷阱黑名单 (Never Do List)](#8-反模式与历史陷阱黑名单-never-do-list)
9. [目录结构与核心导航地图](#9-目录结构与核心导航地图)
10. [质量门禁与验证命令](#10-质量门禁与验证命令)

---

## 1. 项目愿景与定位

**Archilore (筑界)** 是一个 **Local-First (本地优先)** 的全模态 IP 创世工坊与长篇叙事创作工作站（Tauri 2 + React + TipTap，服务在 Rust）。

- **使命**：为虚拟写作提供沉浸式创作环境，对象是长篇虚构文学、网络小说连载、电影/短剧分镜剧本及世界观架构。不做学术论文、学位论文和期刊投稿。
- **核心基石**：
  - **Local-First & BYOK (Bring Your Own Key)**：稿件文件留存在本地，API Key 使用系统钥匙串保存，模型请求从本机直连所选端点；使用云端模型时，选入请求的正文和设定会发送给厂商。
  - **分层记忆治理 (L0~L3)**：通过法则（L0）、档案与关系（L1）、滚动摘要（L2）和当前场景（L3），辅助长篇设定核对；不保证模型识别所有冲突，多级摘要级联尚未实现。
  - **叙事伴写**：基于 Rig 0.45，定位为“创作者协同伴写者 (Co-writer) + 设定守门人 (Lorekeeper)”，坚持**创作者终审制 (Human-in-the-Loop)**。

---

## 2. 不可违背的历史约束清单 (Non-Negotiable Constraints)

以下约束全部提取自创作者在过往真实开发会话中的明确裁决与反复纠偏，具备最高优先级：

### 2.1 品牌与命名规范
1. **产品英文名称**：必须使用 **`Archilore`**（单一大写 A，小写 l，单个词）。
   - ❌ 严禁写为 `ArchiLore`（中间大写 L）。
   - ❌ 严禁拆分为 `Archi Lore`（两个独立词）。
2. **产品中文名称**：**`筑界`**。
3. **去极客化用语**：面向创作者的 UI 文本和提示词，严禁使用“AI OS”、“微内核”、“单回合状态机”、“世界观公理”等令普通用户费解的技术词汇；统一转换为“创作工作台”、“叙事引擎”、“法则与铁律”、“前情提要”等创作者通用语言。

### 2.2 用户注意力与首屏体验
1. **禁止自启弹窗**：应用启动或进入主界面时，**绝对不能自动弹出任何 Modal 弹窗**。用户一打开软件就遭遇弹窗打扰是极差的体验。
2. **聚焦核心动线**：欢迎中心（Welcome Hub）默认仅展示两大最直接的行动点：**[继续上次写作]** 与 **[开启新作品]**。高级设置与模型配置平滑折叠，不喧宾夺主。
3. **防注意力发散**：主界面避免繁杂控件堆砌，坚持渐进式呈现（Progressive Disclosure），80% 的日常写作时间保持极简通透。

### 2.3 作品库只在 Rust
1. **单一引擎**：作品、大纲、正文索引只经过 `crates/archilore-library` 的具名函数。界面不打开数据库，不把 SQL 发到 WebView。查询使用绑定参数，不拼接未转义的字符串。
2. **未发布期无历史兼容包袱**：创作者明确裁决——*“未正式发布前不需要考虑旧实现等兼容”*。不恢复 Electron、Drizzle 或 WebView 里的 sql.js。表结构变更写在 `rusqlite_migration` 里，启动时递增 `user_version`。
3. **软删除规范**：`projects` 与 `outline_nodes` 使用 `deleted_at`。回收站与业务列表默认过滤已删除行。删除分卷时级联其子章节。

### 2.4 模型与 Provider 治理
1. **严禁硬编码模型**：模型必须是动态选择列表，支持从各厂商端点远程实时获取与过滤噪点，并支持用户自定义自由输入。
2. **通配 Provider 生态**：内置支持主流厂商：OpenAI、Google Gemini、Anthropic、DeepSeek、Ollama、Groq、智谱 GLM (Coding Plan) 以及通用的 Codex / 自定义兼容端点。
3. **真实连接测试**：API Key 配置界面必须具备真实可靠的 **[测试连接]** 功能，测试通过后给予明确视觉反馈，避免静默失败。

### 2.5 创作者终审制 (Proposal Pattern)
1. **实体禁止静默落盘**：AI Agent 在推演会话中识别或构想新角色/新设定时，**绝对不允许在后台擅自向数据库执行 INSERT 写入**。
2. **双层消歧与提议卡**：必须先经过实体消歧（比对宇宙与作品内的同名及别名），构造包含 Visual Anchor（生图提示词）的结构化草案，通过前端交互式「角色提议卡」展示，由创作者亲自核对并点击采纳后才原子化入库。

### 2.6 只做虚拟写作
1. **产品范围**：Archilore 只服务虚构世界中的叙事。当前版本的完成标准是长篇小说、短篇故事和连载正文，见 [docs/PROJECT-SPEC.md](docs/PROJECT-SPEC.md)。影视与短剧剧本、跑团记录、互动小说属于同一领域，在各自的使用方式成立前不进入当前验收。
2. **明确排除**：不设计、不实现学术论文、学位论文、课题报告、文献综述、期刊或会议投稿，也不实现说明文、议论文、公文、新闻等非虚构写作流程。
3. **导出边界**：当前验收的导出是已确认章节的 EPUB。出版向 PDF 与剧本 FDX 在对应场景成立后另行验收。禁止新增 LaTeX / IEEE / ACM / Springer 学术模板。

---

## 3. UI/UX 与创作者交互法则 (Refactoring UI)

界面设计严格遵循 **Steve Schoger & Adam Wathan《Refactoring UI》** 原则，保障沉浸心流：

### 3.1 五大界面法则
1. **层级重于大小**：
   - 避免无差别满屏大字或粗暴加粗；
   - 标题采用深色高对比（`text-zinc-900 dark:text-zinc-100 font-semibold`）；
   - 副级信息使用温和灰阶（`text-zinc-500 dark:text-zinc-400`），元数据使用浅灰（`text-zinc-400 text-[11px]`）。
2. **充裕的呼吸空间**：
   - 绝不把界面塞满；编辑器单行字符宽度严格控制在 65~80 汉字以内，左右留白充足；
   - 列表行高舒展（`py-2`），按钮间隙保持统一标准（`gap-2`、`gap-3`）。
3. **告别边框超载 (Avoid Border Overload)**：
   - 杜绝“盒子套盒子套 1px 线”；
   - 区块区分优先使用背景浅色差（Tints）或充裕留白；
   - 悬浮卡片使用柔和微阴影（`shadow-xs` / `shadow-sm`），禁用生硬粗边框。
4. **主色克制原则**：
   - 每一个视图有且仅有一个主行动点（Primary CTA）使用提色；
   - **核心主提色**：Iris 理智蓝 `#5671CB`（年轻、活泼且具现代感，严禁使用俗艳粗糙渐变）；
   - 次要按钮一律使用中性灰底或幽灵按钮（Ghost Button）。
5. **纸张护眼色彩体系**：
   - 提供 4 套沉浸创作主题：白纸模式 (`#FAFAFA`)、墨砚暗黑 (`#121214`)、豆沙绿护眼 (`#E8F0E6`)、羊皮纸经典 (`#FBF8F1`)。

### 3.2 交互闭环与微交互细节
1. **弹窗与浮窗点击外部自闭**：所有的 Popover（如排版调节、目标弹窗、删除微确认）和 Modal 弹窗，必须绑定外部点击监听或遮罩点击，用户点击外部空白区域必须立即平滑关闭，不得出现“点不掉”的顽固浮窗。
2. **操作就近原则 (Proximity Rule)**：
   - 危险操作（如删除章节、删除作品）必须紧靠目标项所在位置，触发局部就近的气泡确认框（`ConfirmPopover`）；
   - 坚决避免让用户从屏幕左端长距离移动鼠标到屏幕右端才能完成确认。
3. **面板弹性缩放**：侧边栏、大纲面板、伴写面板必须支持拖拽调整尺寸（`PanelResizer`），并对小窗口提供平滑折叠，禁止硬编码固定宽度导致内容截断。
4. **禁止使用破坏性响应式类隐藏关键控件**：
   - ⚠️ 绝对禁止使用 `hidden 2xl:flex` 隐藏字体排版等核心操作！必须确保在 13~16 寸主流笔记本（1080P/2.5K 分辨率）上功能完整可见。

---

## 4. 双层空间与文风体系

### 4.1 Workspace (IP 宇宙) vs Project (单本作品)
- **Workspace (IP 宇宙 / 创作集)**：
  - 世界观架构的最高自治单元；
  - 拥有共享的 **L0 绝对法则 (Axioms)**、**L1 共享人物与关系图谱** 以及 **宇宙专属文笔设置**；向量检索尚未实现，见 [TODO.md](TODO.md)；
  - 严格物理与逻辑隔离：不同宇宙之间的公理与文风绝不混淆（例如硬科幻宇宙的“冷峻白描”绝不能污染修真宇宙的“古典空灵”）。
- **Project (单本作品 / 故事)**：
  - 挂靠于特定 Workspace；
  - 拥有独立的篇卷大纲树（`OutlineNode`）、正文块（`ContentBlock`）、出场角色激活表与伏笔流（`Foreshadowing`）。

### 4.2 分宇宙独立文风体系 (Universe-level Writing Style)
创作者确立的文风自治法则：
$$\text{Writing Style} \in \text{Workspace (IP 宇宙)}$$
- **定位**：文笔设置彻底归属于 IP 宇宙（Workspace）。每个宇宙拥有唯一的独立行文风范与禁忌词库，不需要复杂的全局/作品多层级继承与合并。
- **作用机制**：宇宙内部的所有作品自动遵循该宇宙的文笔偏好，切换宇宙时即时切换。
- **文风档案构成**：文学流派预设（如古典仙侠、冷峻硬科幻、网文快节奏）、叙事视角 POV（第一人称 / 第三人称限知 / 第三人称全知）、行文基调与氛围、去 AI 味白描强度、禁忌套话黑名单、专属风格提示词附注。
- **装配位置**：在 Agent 伴写微内核推演时作为 **L0.5 风格公理** 动态装配至 Prompt 中。

---

## 5. AI Agent 微内核与叙事工具链

### 5.1 运行时选型与生命周期
- 内核库：Rig 0.45。每个命名厂商走自己的客户端；只有自定义端点按 OpenAI 协议。同一套工具循环。
- 会话生命周期：组装提示 ➔ 流式正文 ➔ 工具调用（Rust 服务）➔ 工具结果剪枝 ➔ 记忆沉淀。

### 5.2 Attention Sinks 上下文动态装配
针对长篇创作多轮交互防发散：
1. **Head Anchor (头部锚点)**：保留第 1 轮创作者核心诉求，为多轮协商提供参照。
2. **Tail Window (活跃尾部窗)**：保留最近 $K$ 轮（默认 4 条）最新对白，保证当下语境连贯。
3. **Middle Folding (中间协商折叠)**：将中间轮次的冗长推演压缩为紧凑备忘，减少重复上下文。

### 5.3 Tool Result 动态剪枝 (Pruning)
- 引擎自动将 2 轮前的工具结果剪枝替换为高密度单行摘要（如 `[设定审计: 发现 2 处冲突]`），减少重复材料；具体节省量取决于会话，不声明固定比例。

### 5.4 专属叙事工具集 (Narrative Tools)
叙事工具实现在 `crates/archilore-narrative`，由伴写服务按需构造，共享 `Arc<Library>`：
- `audit_lore`: 世界观合规性与战力逻辑只读审计；
- `propose_character`、`propose_location`: 消歧后返回人物/地点提议卡，未采纳不写入档案；
- `record_foreshadowing`: 返回伏笔确认卡，未确认不落盘；
- `get_outline`、`create_outline_node`、`update_outline_node`、`batch_create_chapters`: 查询和管理当前作品的大纲；
- `delete_outline_node`: 返回删除确认卡，不直接删除。

节奏分析与润色由独立命令调用 Rust 服务，不作为当前伴写工具注册。工具及回合行为见 [AGENT_SYSTEM.md](docs/specs/AGENT_SYSTEM.md)。

### 5.5 双轨记忆代谢 (Memory Metabolism)
切换或新建会话时，对旧的非生成中会话提取摘要；章节定稿时提取章节摘要。两者使用双轨记忆沉淀：
1. **主通道**：LLM 结构化提取剧情推进摘要、关键事件、人物状态变迁、好感度流转与潜伏暗线；
2. **保底通道**：无网络或 API 异常时，自动回退至规则启发式提取，保证单机本地创作永不中断；
3. **沉淀回写**：更新 L2 滚动摘要（`rolling_summaries`）与大纲节点摘要（`outline_nodes.ai_summary`）。

---

## 6. 数据持久层

作品库在 `crates/archilore-library`。表结构是 `rusqlite_migration` 的迁移序列，打开库时执行。正文块在 `crates/archilore-blocks`，路径由作品库解析。API Key 在系统钥匙串（`crates/archilore-secrets`），不进 SQLite。

新增表或列时追加一条迁移，不要在界面或命令层另开数据库。查询放在库 crate 的具名函数里，参数用绑定。界面只调用 Tauri 命令。

---

## 7. 技术栈与代码质量守则

### 7.1 技术栈版本锁定
- **包管理器**：必须使用 **`pnpm`**（严禁使用 npm 或 yarn）；
- **Node.js**：`>= 20.0.0`；
- **前端核心**：React 19, TipTap (ProseMirror), Tailwind CSS, Zustand, Lucide React；
- **桌面入口**：Tauri 2。`pnpm dev` 启动桌面；`pnpm build` 只构建前端；安装包是 `pnpm build:tauri`。
- **桌面服务**：`src-tauri/` + `crates/archilore-{library,blocks,secrets,models,narrative,agent}`。禁止恢复 Electron、Node sidecar、WebView + sql.js。编译需要 rustc 1.97 或更新。
- **手机**：iOS / Android 另开里程碑，不放进日常 `pnpm dev`。
- **伴写内核**：Rig 0.45。每个命名厂商用自己的客户端（OpenAI、DeepSeek、Groq、Ollama、智谱、OpenRouter、Anthropic、Gemini）。只有「自定义端点」按 OpenAI 协议。这些客户端共用角色提议工具。

### 7.2 TypeScript 严格零容忍
- `strict: true`，编译无任何 warning；
- 严禁任何形式的 `any` 侵蚀！对于动态参数必须使用 `unknown` 并配合类型守卫（Type Guard）或 Zod / TypeBox 校验；
- 类型定义优先使用 `interface`；联合类型或工具映射使用 `type`；
- 所有 IPC 通信必须双向类型化，通道名在 `src/shared/constants.ts` 集中定义。

### 7.3 单元测试规范 (Vitest)
- 界面与共享类型的单元测试置于 `tests/unit/*.test.ts`。
- 作品库、伴写和叙事工具的行为测试放在对应 crate 的 `cargo test`。

---

## 8. 反模式与历史陷阱黑名单 (Never Do List)

下述问题在过往迭代中曾导致严重的创作者投诉或系统 Bug，修改代码时**务必规避**：

| 错误模式 | 危害与后遗症 | 正确做法 |
|:---|:---|:---|
| ❌ 在正文排版控件上使用 `hidden 2xl:flex` | 90% 创作者使用 13~16 寸屏幕，排版工具被彻底隐藏不可用 | 使用紧凑自适应排版浮窗（`TypographyPopover`）或平滑收纳 |
| ❌ 删除大纲分卷后，其下的章节节点依然游离显示 | 界面层级错乱，破坏树状大纲完整性 | 删除父分卷时执行级联递归更新，或在状态管理中同步清除子节点 |
| ❌ 侧边栏与下拉菜单发生 z-index 穿透与层级遮挡 | 创作者无法点击下拉选项，UI 破损 | 严格分层管理 z-index，复杂菜单采用 Portal 挂载至顶层 DOM |
| ❌ 大纲与正文使用假数据 (Mock) 占位 | 误导创作者，数据无法持久化 | 所有视图严格连通 Zustand Store 与真实的 IPC 数据持久层 |
| ❌ API Key 密钥输入框无测试按钮直接保存 | 创作者不知道 Key 是否填写正确或额度耗尽 | 必须配备 `[测试连接]` 按钮，返回真实厂商的测通状态 |
| ❌ AI Agent 在推演时直接将构思角色写进数据库 | 产生大量由于模型幻觉或代称误解带来的垃圾实体 | 实行 Proposal 提议卡模式，创作者手动点击确认才入库 |
| ❌ 在界面或 WebView 里打开 SQLite、拼接 SQL | 第二套数据库，和作品库分叉 | 查询只放在 `archilore-library` 的具名函数里，参数绑定 |
| ❌ 文风设置搞多层嵌套继承导致设置繁琐易混淆 | 创作者面对全局/宇宙/作品多级覆盖与词库并集心智负担极大 | 彻底收敛为分宇宙独立设置，一屏直观配置 |

---

## 9. 目录结构与核心导航地图

```
archilore/
├── DESIGN.md                              # 视觉风格、布局和交互设计规范
├── CHANGELOG.md                           # 项目版本更新记录
├── TODO.md                                # 项目开发计划和当前进度
├── docs/                                  # 架构与设计权威文档
│   ├── PROJECT-SPEC.md                   # 项目定位、产品目标和功能范围
│   ├── ARCHITECTURE.md                    # 系统上下文、进程拓扑与 C4 架构
│   ├── MIGRATION.md                       # 桌面迁移契约对照
│   ├── MIGRATION-ACCEPTANCE.md            # 原生与自动化验收结果、待验边界
│   ├── COMPONENT-GUIDELINES.md            # 组件开发、样式、依赖和无障碍规范
│   ├── PAGE-STRUCTURE.md                  # 页面和组件详情页结构说明
│   ├── DEVELOPMENT.md                     # 开发环境、检查与隔离验收
│   ├── REGISTRY.md                        # 构建、校验和分发说明
│   ├── DEPLOYMENT.md                      # 项目构建与部署说明
│   └── specs/                             # 当前实现说明
│       ├── AGENT_SYSTEM.md               # Rig 回合、工具与会话治理
│       ├── CONTEXT_WINDOW_GOVERNANCE.md  # 预算、折叠与超限重试
│       ├── MEMORY_SYSTEM.md              # 记忆来源、摘要与写回边界
│       └── SECURITY.md                   # 密钥、请求数据与权限边界
├── src-tauri/                             # Tauri 壳：窗口与具名命令，启动时不打开库
├── crates/                                # library, blocks, secrets, models, narrative, agent
├── src/
│   ├── renderer/                          # React 19 界面，经 Tauri adapter 调命令
│   │   ├── components/                    # 创作者界面组件
│   │   │   ├── editor/                    # TipTap 正文编辑、排版与去 AI 味
│   │   │   ├── outline/                   # 篇卷大纲树与伏笔标记
│   │   │   ├── agent/                     # 伴写面板、DAG 分支树与角色提议卡
│   │   │   ├── workspace/                 # IP 宇宙切换与创作集管理
│   │   │   └── settings/                  # 综合设置中心 (模型、排版、文风)
│   │   ├── platform/                      # window.api 的 Tauri 实现
│   │   ├── types/desktop.d.ts             # WindowApi 桌面接口
│   │   └── stores/                        # Zustand 状态切片
│   └── shared/                            # 界面与命令共用的类型与常量
└── tests/                                 # 单元测试与质量验证套件
```

---

## 10. 质量门禁与验证命令

在任何代码修改或功能提交前，**必须且至少执行以下质量验证**，且必须 100% 成功：

```bash
# 1. TypeScript（共享类型与界面）
pnpm run typecheck

# 2. 界面单元测试
pnpm test

# 3. 前端生产构建
pnpm run build

# 4. 改过 Rust 时，再跑对应 crate
cargo check -p archilore
cargo test -p <touched-crate>
```

---
*本宪章由 Archilore 架构委员会维护，任何对核心法则与约束的补充，须在对应会话中达成充分技术共识后同步更新至本文档。*

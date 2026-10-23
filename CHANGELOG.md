# 更新日志 (Changelog)

本项目的所有重要变更都将记录在此文件中。

格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，并且本项目遵循 [语义化版本 (Semantic Versioning)](https://semver.org/lang/zh-CN/) 规范。

---

## [0.1.0] - 2024-XX-XX (未发布)

**Archilore (筑界)** 首个内部里程碑版本，确立了 Local-First 本地优先与 BYOK 架构，完成了写作核心体验、IP 宇宙数据持久层与 Pi Agent 伴写微内核的基础设施搭建。

### Added
- Electron + React 19 + electron-vite 项目脚手架搭建
- TipTap 富文本编辑器集成（正文编辑、排版浮窗 TypographyPopover）
- 四色护眼纸张模式（白纸、墨砚暗黑、豆沙绿、羊皮纸）
- 多级篇卷大纲树（OutlineSidebar），支持拖拽排序与就近删除确认
- IP 宇宙 (Workspace) 与单本作品 (Project) 双层隔离架构
- Drizzle ORM 全量数据持久层（Schema 定义、initializeSchema 增量迁移）
- BYOK 多厂商 API Key 管理（Electron safeStorage 硬件级加密）
- 真实连接测试功能（测试连通性与延迟反馈）
- Pi Agent 伴写微内核集成（@earendil-works/pi-agent-core + pi-ai）
- Attention Sinks 上下文动态装配（Head Anchor + Middle Folding + Tail Window）
- Tool Result 动态剪枝（过期工具输出单行化压缩）
- L0~L3 分层记忆治理框架
- 伴写面板（PiAgentPanel）与 DAG 会话树
- 命令面板（CommandPalette，Cmd+K 唤出）
- 欢迎中心（WelcomeHub）与故事向导（StoryWizardModal）
- EPUB 导出引擎
- 底部状态栏（StatusBar）与每日目标弹窗（DailyGoalPopover）
- 世界观关系图谱可视化（WorldGraphModal，基于 ReactFlow）
- 剧情节奏曲线分析（PacingCurveModal）
- 伏笔看板（PlotHooksKanban）
- 去 AI 味润色工具（DeAiModal）
- TXT 导入功能（ImportTxtModal）
- 回收站与软删除机制（RecycleBinModal）
- 场景与地理空间工坊（LocationModal）：支持地标据点、室内空间、旷野险境、秘境位面全模态空间建模，支持感官氛围描写、势力与铁律规则、生图锚点锁定
- 人物档案工坊（CharacterModal）：支持主角/配角/反派/龙套多维人设、外貌生图 Prompt、心理弱点动机与超能力/行为禁忌配置
- 创作者终审制提议卡交互（CharacterProposalCard, LocationProposalCard）：伴写推演生成实体禁止静默入库，提供一键采纳、设为本章地点与微调定稿
- 正文实体智能提取工坊（EntityExtractorModal）：双层消歧比对、扫描当前章节正文并一键批量勾选入库
- 全书大纲宏观架构模式与「AI 大纲规划」交互闭环：解决无激活章节空态下按钮点击无反应的假死问题，升级为 Split-Button 分体式规划按钮与就近浮窗（规划后续 3 章、全新分卷、节奏伏笔排查与自由构想），打通跨组件伴写 Tab 状态同步（openAgentWithTab）与流式推演驱动。
- AI 智能人物与场景构想生成器（entity-generator）：支持启发式保底与多厂商 LLM 结构化生成
- 伴写面板（PiAgentPanel）全新升级 5-Tab 空间资产治理（助手、设定、角色、场景、排查），支持 AI 一键构想与正文就近引用
- 世界观实体与空间拓扑图谱画布（WorldGraphModal）全面整合场景节点与语义连线，直通人物与场景编辑
- TipTap 编辑器顶栏地点感知与快捷查看（正文书写时顶栏直观呈现本章场景徽章，点击直达场景工坊查看感官光影与规则）
- 宇宙万物灵感名录工坊（Naming Forge）：支持角色人名、地理场景、功法绝学、神兵器物、宗门势力 5 大核心维度智能推演，全模态支持指定姓氏、性别、品阶与属性
- 宇宙级实体防重名与消歧引擎（Anti-Collision Engine）：推演前自动检索在册全部人物与场景，杜绝撞名撞音吃书
- 人物与场景工坊行内灵感助手（InPlaceNameHelper）：CharacterModal 与 LocationModal 名称栏就近一键唤出灵感推荐并快速填入
- 全局命令面板集成（Cmd+K 可直接直达「宇宙万物灵感起名工坊」）
- 世界观核心设定（Axioms）全面接入 AI 赋能：支持「AI 智能构想」一键生成因果严密且具代价反噬的设定草案，以及在录入卡片中支持「AI 辅助扩写」深化机制与红线规则
- 伴写面板（PiAgentPanel）设定/角色/场景三大资产栏头自适应排版重构：解决侧边栏窄屏下标题与多按钮挤占折行的问题（如“保/存”、“场景与地理/空间”尴尬分行），重塑为「标题主控顶栏」+「独立横向快捷工具条」，全量控件锁定 `shrink-0 whitespace-nowrap`
- 设定公理卡片完备化：补齐行内编辑（Edit3）与就近二次确认安全删除机制
- 伴写推演全链路暂停与取消（Abort/Cancel Flow）：新增 `chat:abort` 与 `agent:cancel` IPC 通道，在主进程通过 `Agent.abort()` / `AbortController` 优雅终止正在进行的 LLM 流式输出；在 Preload、Zustand Store (`abortCowrite`)、伴写面板（推演按钮动态变形为红色停止按钮、推演状态悬浮胶囊一键停止）以及 TipTap 编辑器（AI 续写按钮动态变形为停止按钮）全面集成中断操作，平滑保留已生成 Token 并提供温和反馈。
- 伴写推演空态消息气泡与悬挂按钮治理：修复流式输出初始阶段空内容气泡渲染不完整、底栏操作按钮（插入正文/复制/重新推演）提前暴露的问题，确保在内容就绪且推演结束后再渐进显示操作按钮。
- 暗色主题（墨砚暗黑 / night）全栈深度贯通与修复：
  - 根因治理：Tailwind CSS 的 `darkMode: 'class'` 依赖根节点 `.dark` 类，此前切换至墨砚黑时未向 `document.documentElement` 注入 `.dark`，导致 WelcomeHub 呈现 `#FAFAFA` 亮灰、设置弹窗字体卡片保持亮白背景；
  - 启动阶段零闪烁：在 `main.tsx` 挂载前预读取本地存储排版偏好，若为夜间模式直接在顶层激活 `dark`；
  - 运行时即时响应：在 `App.tsx` 中同步监听 `paperTheme === 'night'`，无缝切换 `document.documentElement` 与 `document.body` 的 `dark` 类；
  - 界面微调：规范化 `SettingsModal` 等浮层与卡片的暗黑背景（`dark:bg-[#18181B]` 与 `zinc-*` 阶梯灰阶），消除高亮反差。
- 伴写推演断点一键恢复与无缝续写（Resume / Continuation Flow）：
  - 架构与数据纯净度：新增 `chat:resume` IPC 通道与 `streamResumeChatSession`，针对被创作者暂停或中断的 Assistant 消息，提取截断末尾 150 字作为续写语义锚点，命令模型紧接此处直接展开正文；
  - 原位拼接回写：新生成的流式 Token 实时无缝追加至原消息末尾，并在数据库中原子化更新原消息，不生成冗余的机械式 Prompt 对话轮次，彻底杜绝历史消息碎裂；
  - 智能断句融合：自动识别末尾字符属性（句末标点 vs 中途断词），避免中途断句被生硬断行；
  - 视觉与操作触达：在被暂停消息顶栏呈现黄色「推演已暂停」徽标，在消息操作栏提供优先主行动点 **`[▶ 恢复推演]`**；并在会话底部提供浮动快速恢复胶囊，创作者一键即可续接创作。
- Vitest 单元测试套件扩充至 18 测试套件 110 用例 100% 全量通过


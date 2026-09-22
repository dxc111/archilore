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
- Vitest 单元测试框架集成

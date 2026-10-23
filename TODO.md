# Archilore (筑界) — 开发计划与进度追踪

> 产品完成标准以 [docs/PROJECT-SPEC.md](docs/PROJECT-SPEC.md) 为准。本页是工程排期，不单独构成需求。剧本、印刷、跑团、配音和加密同步未完成，不表示当前版本失败。

## V1.0 MVP — 匠人工坊 (The Artisan's Sanctuary)
Estimated: 4 weeks

### ✅ 已完成
- [x] Electron + React 19 + electron-vite 项目框架
- [x] TipTap 富文本编辑器与四色护眼纸张
- [x] 排版浮窗（TypographyPopover）
- [x] 多级篇卷大纲树（OutlineSidebar）
- [x] Workspace / Project 双层隔离架构
- [x] Drizzle ORM 全量持久层与 initializeSchema 增量迁移
- [x] BYOK 多厂商 API Key 管理与真实连接测试
- [x] Pi Agent 伴写微内核集成与长篇 Attention Sinks
- [x] L0~L3 分层记忆治理框架（公理、图谱、滚动摘要、在场网络）
- [x] 伴写面板（PiAgentPanel）全新 5-Tab 空间资产治理（助手、设定、角色、场景、排查）
- [x] 角色卡片系统完善与人物档案工坊（CharacterModal，支持多维人设、生图锚点、就近编辑与提及）
- [x] 场景与地理空间工坊（LocationModal，支持地标据点/室内空间/旷野险境/秘境位面、环境感官细节与铁律规则）
- [x] 实体提议卡模式（Proposal Pattern）与创作者终审制（CharacterProposalCard, LocationProposalCard，实体禁止静默落盘）
- [x] 正文实体智能提取工坊（EntityExtractorModal，双层消歧比对与一键批量勾选入库）
- [x] AI 智能人物/场景构想生成器（启发式与大模型双轨生成，一键唤起工坊微调）
- [x] 世界观实体与空间拓扑图谱画布（WorldGraphModal，基于 ReactFlow 的人物-场景-公理-关系全景呈现与直通编辑）
- [x] 宇宙万物灵感名录工坊（NamingForgeModal，涵盖角色/场景/功法/神兵/势力 5 大维度，自动消歧防撞名）
- [x] 行内灵感起名微组件（InPlaceNameHelper，在人物工坊与场景工坊中就近唤出推荐）
- [x] 命令面板 (Cmd+K)
- [x] 欢迎中心与故事向导
- [x] EPUB 导出
- [x] 底部状态栏与每日目标
- [x] 世界观核心设定（Axioms）AI 智能构想、辅助扩写、行内编辑与就近安全删除
- [x] 伴写面板（PiAgentPanel）设定/角色/场景栏头自适应与无折行快捷工具条重构
- [x] 伴写推演全链路暂停与取消（Abort/Cancel Flow，主进程与多视图联动、保留已生成内容）
- [x] 伴写推演断点一键恢复与无缝原位续写（Resume Flow，语义锚点续接、杜绝对话碎片化）
- [x] 暗色主题（墨砚暗黑 / night）全栈深度贯通与首屏无闪烁治理
- [x] Vitest 单元测试框架（18 套件 110 用例全量通过）

### 🚧 进行中
- [ ] L0 世界观公理高级编辑器与公理导入导出
- [ ] L2 滚动摘要自动代谢深度打通
- [ ] 导出引擎完善（格式校验与元数据自定义）

### 📋 待启动
- [ ] E2EE 零知识加密同步基础架构
- [ ] 文风档案与 L0.5 风格公理装配深化
- [ ] Playwright 端到端测试套件

## V1.5 跨模工坊 (The Genesis Forge)
Estimated: 4 weeks

- [x] 角色与场景提议卡模式（Proposal Pattern）前端交互
- [x] 实体消歧引擎（双层同名/别名比对）
- [ ] DAG 分支时间旅行（平行世界线切换回溯）
- [ ] 去 AI 味润色工具（clean_de_ai）增强
- [ ] 节奏爽点雷达（evaluate_pacing）
- [x] 角色与场景立绘 Visual Anchor 生图提示词锁定
- [ ] FDX 电影剧本导出
- [ ] E2EE 加密同步（XChaCha20-Poly1305 + WebDAV/S3）

## V2.0 出版引擎 (The Publishing Engine)
Estimated: 6 weeks

- [ ] Typst WASM 印刷级 PDF 排版（出血位 + CMYK + 装订边距），只服务小说与设定集
- [ ] 互动小说导出格式
- [ ] 物理 Vault 保管库协同（Git 追踪 + 目录挂载）
- [ ] Kokoro TTS ONNX 对白配音引擎
- [ ] 世界观公理模板市场（Axiom Packs）

---

> 路线图由 Archilore 架构委员会维护，实际进度可能根据创作者反馈调整。

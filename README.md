# 🏛 Archilore — 筑界

> **AI 驱动的全模态 IP 创世工坊**

以结构化世界观与分层记忆为引擎，以 Pi Agent 为微内核，提供"对话即构思"的零门槛创作体验，打通从正文起草、角色立绘、短剧分镜、对白配音到实体书印刷排版的完整商业闭环。

## ✨ 核心特性

- **🌱 零门槛创作** — 一句话脑洞，自动生成世界观、角色卡片与多级大纲
- **✍️ 智能伴写** — `@` 唤出角色卡片，设定冲突实时检测与修复建议
- **🧠 分层记忆** — L0~L3 四层记忆治理，百万字创作不崩坏
- **🎨 跨媒介工坊** — 角色立绘、影视分镜、FDX 剧本、对白配音
- **📚 工业级出版** — Typst 印刷级 PDF、EPUB 电子书、LaTeX 学术投稿包
- **🔒 隐私至上** — 真·BYOK 自备密钥 + E2EE 零知识加密同步

## 🚀 快速开始

```bash
# 安装依赖
pnpm install

# 启动开发模式
pnpm dev

# 构建生产版本
pnpm build

# 打包 macOS 应用
pnpm build:mac
```

## 📐 架构概览

```
Electron App
├── 渲染进程 (React 19 + TipTap + Tailwind) # UI 层 (Refactoring UI 规范)
│   ├── Block 编辑器 (四色护眼纸张 + 排版浮窗)  # 沉浸正文编辑
│   ├── 大纲树 (篇卷目录 + 伏笔状态流)       # 多级剧情结构
│   ├── IP 宇宙与多作品管理 (Workspace)     # 宇宙设定隔离
│   ├── 角色/设定卡片与提议卡 (Proposal)     # 创作者终审实体库
│   └── Pi Agent 伴写面板 (DAG 分支历史)    # 协同推演与多分支时间旅行
│
├── IPC Bridge (contextBridge)            # 强类型双向安全通信网关
│
├── 主进程 (Node.js)                      # 核心引擎
│   ├── Pi Agent 叙事微内核 (pi-agent-core) # Attention Sinks + Tool Pruning
│   ├── 专属叙事工具链 (Narrative Tools)     # De-AI / 节奏爽点 / 伏笔 / 设定审计
│   ├── L0~L3 记忆与双轨代谢引擎             # 分层记忆治理与剧情沉淀
│   ├── BYOK 凭据安全治理 (safeStorage)    # 多厂商连接测试 + Keychain/DPAPI
│   ├── E2EE 同步引擎 (XChaCha20-Poly1305) # WebDAV/S3 盲化加密
│   └── 工业级导出引擎                     # EPUB / Typst PDF / FDX / LaTeX
│
└── 本地存储 (Local-First)
    ├── SQLite (Drizzle ORM 持久化)        # 强类型 Schema + 自动化增量迁移
    ├── 物理保管库 (Local Vaults)          # 文件系统目录隔离与 Git 追踪
    ├── Block 分块文件 (JSON Blocks)       # 正文懒加载与细粒度 diff
    └── 资源缓存 (Asset Cache)             # 立绘/生图锚点/音频资产
```

## 📖 文档导航

- [品牌战略与产品定位全景](docs/BRAND_STRATEGY.md) — 品牌双名诠释、造物哲学、四大目标用户画像与差异化护城河
- [Agent 协作宪章与开发指引](AGENTS.md) — **最高指导宪章**：历史约束总谱、开发禁区与代码质量门禁
- [系统架构全景](docs/ARCHITECTURE.md) — 进程隔离、容器拓扑、Drizzle ORM 与 ADR 架构决策
- [AI Agent 系统与会话治理](docs/AGENT_SYSTEM.md) — Pi Agent 微内核、DAG 消息树、Attention Sinks 与提议卡模式
- [UI/UX 设计系统规范](docs/DESIGN_SYSTEM.md) — 基于 *Refactoring UI* 的极简色彩、排版与注意力保护法则
- [分层记忆系统详解](docs/MEMORY_SYSTEM.md) — L0~L3 记忆治理与双轨记忆代谢机制
- [安全与隐私架构](docs/SECURITY.md) — 真·BYOK 凭据保险箱与 E2EE 零知识同步
- [开发指南](docs/DEVELOPMENT.md) — 环境搭建、Drizzle ORM 开发与测试规范
- [文本排版与文风评估报告](docs/Text_And_Style_Settings_Evaluation.md) — 排版体验与三级文风继承演进方案
- [多宇宙架构评估报告](docs/Workspace_Architecture_Evaluation.md) — Workspace IP 宇宙与作品分层治理方案

## 🗺 路线图

| 阶段 | 周期 | 核心功能 |
|:---|:---|:---|
| **V1.0 MVP** | 4 周 | 大纲树、角色卡片、L0~L3 记忆、Pi Agent 伴写、@ 唤出、BYOK、Drizzle ORM、EPUB 导出 |
| **V1.5 工坊** | 4 周 | 角色提议卡、DAG 分支时间旅行、去 AI 味、节奏爽点雷达、角色立绘、FDX 剧本、E2EE 同步 |
| **V2.0 出版** | 6 周 | Typst 印刷排版、LaTeX 学术包、互动小说导出、物理 Vault 协同 |

## 📄 许可证

MIT


# 🏛 Archilore — 筑界

> **面向虚拟写作的本地创世工作台**

长篇连载作者在本地打开上次章节，写完今天的正文。新设定经作者确认后才进入作品。需求见 [产品需求文档](docs/PROJECT-SPEC.md)。

## ✨ 核心特性

- **✍️ 继续写作** — 打开上次章节，稿子留在本机
- **🧠 设定核对** — 章末查看可能不一致的名字、法则和未回收伏笔
- **🤝 伴写** — 草稿停在面板里，插入后才进入章节
- **📚 书稿导出** — 已确认章节可导出 EPUB
- **🔒 密钥与稿件** — 密钥留在本机；使用云端模型时，这次发送的正文会离开电脑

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

下图是代码结构，不是当前版本要交付的能力。完成标准见产品需求文档。

```
Electron App
├── 渲染进程 (React 19 + TipTap + Tailwind)
│   ├── 稿纸编辑器 (四色纸张 + 排版)
│   ├── 大纲树 (卷 / 章)
│   ├── 系列设定与单本作品
│   ├── 待确认的人物与设定
│   └── 伴写面板 (草稿，插入后才进正文)
│
├── IPC Bridge (contextBridge)
│
├── 主进程 (Node.js)
│   ├── 伴写运行时
│   ├── 设定核对、伏笔清单、修订
│   ├── 分层记忆
│   ├── 自备密钥 (safeStorage)
│   └── EPUB 导出
│
└── 本地存储
    ├── SQLite (Drizzle ORM)
    └── 章节与附件文件
```

## 📖 文档导航

### 根目录文档

| 文档 | 说明 |
|:---|:---|
| [AGENTS.md](AGENTS.md) | **最高指导宪章** — 历史约束总谱、开发禁区与代码质量门禁 |
| [DESIGN.md](DESIGN.md) | 视觉风格、布局和交互设计规范 (Refactoring UI 法则) |
| [CHANGELOG.md](CHANGELOG.md) | 项目版本更新记录 |
| [TODO.md](TODO.md) | 项目开发计划和当前进度追踪 |

### docs/ 核心文档

| 文档 | 说明 |
|:---|:---|
| [PROJECT-SPEC.md](docs/PROJECT-SPEC.md) | 现行产品需求：用户、场景、范围与验收 |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | 系统架构、目录结构、数据模型与 ADR 架构决策 |
| [COMPONENT-GUIDELINES.md](docs/COMPONENT-GUIDELINES.md) | 组件开发、样式、依赖和无障碍规范 |
| [PAGE-STRUCTURE.md](docs/PAGE-STRUCTURE.md) | 页面和组件详情页结构说明 |
| [DEVELOPMENT.md](docs/DEVELOPMENT.md) | 项目开发环境与组件发布流程 |
| [REGISTRY.md](docs/REGISTRY.md) | 构建、校验和分发说明 |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | 项目构建与部署说明 |

### docs/specs/ 深度技术子规范

| 文档 | 说明 |
|:---|:---|
| [AGENT_SYSTEM.md](docs/specs/AGENT_SYSTEM.md) | Pi Agent 微内核、DAG 消息树与叙事工具链 |
| [CONTEXT_WINDOW_GOVERNANCE.md](docs/specs/CONTEXT_WINDOW_GOVERNANCE.md) | 上下文窗口不足治理与自愈降级规范 |
| [MEMORY_SYSTEM.md](docs/specs/MEMORY_SYSTEM.md) | L0~L3 分层记忆系统详解 |
| [SECURITY.md](docs/specs/SECURITY.md) | BYOK 凭据安全与 E2EE 零知识同步架构 |

### docs/archive/ 历史评估报告

| 文档 | 说明 |
|:---|:---|
| [BRAND_STRATEGY.md](docs/archive/BRAND_STRATEGY.md) | 品牌战略全景规划 (已提取至 PROJECT-SPEC.md) |
| [Text_And_Style_Settings_Evaluation.md](docs/archive/Text_And_Style_Settings_Evaluation.md) | 文本排版与文风评估报告 |
| [Workspace_Architecture_Evaluation.md](docs/archive/Workspace_Architecture_Evaluation.md) | 多宇宙架构评估报告 |

## 🗺 路线图

| 阶段 | 周期 | 核心功能 |
|:---|:---|:---|
| **当前版本** | 见需求文档 | 继续写作、本地保存、待确认档案、章末核对、伴写插入、EPUB |
| **以后** | 场景成立后再验收 | 剧本与 FDX、印刷参数、跑团可切换记录、配音、加密同步 |

## 📄 许可证

MIT


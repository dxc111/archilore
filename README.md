# 🏛 ArchiLore — 筑界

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
├── 渲染进程 (React + TipTap)     # UI 层
│   ├── Block 编辑器               # 正文编辑
│   ├── 大纲树                     # 多级目录
│   ├── 角色/设定卡片面板          # 世界观管理
│   └── Pi Agent 面板              # AI 伴写
│
├── IPC Bridge (contextBridge)     # 类型安全通信
│
├── 主进程 (Node.js)               # 核心引擎
│   ├── Pi Agent 微内核            # 意图路由 + 记忆管理
│   ├── L0~L3 记忆引擎            # 分层记忆治理
│   ├── BYOK 凭据管理             # safeStorage + 系统钥匙串
│   ├── E2EE 同步引擎             # WebDAV/S3 盲化加密
│   └── 导出引擎                   # EPUB / Typst PDF / FDX / LaTeX
│
└── 本地存储
    ├── SQLite                     # 项目元数据
    ├── Block 分块文件             # 正文内容
    └── 资源缓存                   # 立绘/音频
```

## 📖 文档

- [系统架构](docs/ARCHITECTURE.md) — 分层架构与 C4 模型
- [开发指南](docs/DEVELOPMENT.md) — 环境搭建与开发规范
- [分层记忆详解](docs/MEMORY_SYSTEM.md) — L0~L3 记忆治理技术方案
- [安全与隐私](docs/SECURITY.md) — BYOK + E2EE 安全架构

## 🗺 路线图

| 阶段 | 周期 | 核心功能 |
|:---|:---|:---|
| **V1.0 MVP** | 4 周 | 大纲树、角色卡片、L0~L3 记忆、Pi Agent 伴写、@ 唤出、BYOK、EPUB 导出 |
| **V1.5 工坊** | 4 周 | 角色立绘、影视分镜、FDX 剧本、角色配音、E2EE 同步 |
| **V2.0 出版** | 6 周 | Typst 印刷排版、LaTeX 学术包、互动小说导出、DAG 画布 |

## 📄 许可证

MIT

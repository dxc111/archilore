# Archilore — 筑界

面向长篇小说、短篇故事和连载创作的本地写作工作台。桌面采用 Tauri 2，界面采用 React 19 / TipTap，作品库与伴写服务在 Rust。

## 当前能力

- 继续上次章节，管理分卷、大纲、正文与回收站。
- 按作品和宇宙组织人物、地点、法则、关系及伏笔。
- 使用自备密钥伴写；人物和地点先出提议，采纳后建档；草稿插入后才进入正文。
- 导入 TXT / Markdown，导出 EPUB、TXT 和保管库 Markdown。
- API Key 保存在系统钥匙串。使用云端模型时，本次请求的正文与设定会发送到所选端点。

产品范围以 [产品需求](docs/PROJECT-SPEC.md) 为准。macOS 核心流程和真实 OpenAI 已验证；窗口拖拽、文件拖入与其他平台的待验项见 [验收记录](docs/MIGRATION-ACCEPTANCE.md)。

## 开发与构建

需要 Node.js 20+、pnpm 9+、Rust 1.97+，以及当前系统的 Tauri 原生构建环境。

```sh
pnpm install
pnpm dev             # 启动 Tauri 桌面
pnpm run typecheck
pnpm test
pnpm run build       # 只构建前端 dist/
pnpm build:tauri      # 构建当前系统的桌面安装包
```

开发环境与测试说明见 [DEVELOPMENT.md](docs/DEVELOPMENT.md)，打包和数据位置见 [DEPLOYMENT.md](docs/DEPLOYMENT.md)。

## 结构

```text
src/renderer/                 React、TipTap、Zustand 和桌面适配层
src/shared/                   类型、规则、命令与事件名称
src-tauri/                    窗口、原生对话框、权限和具名命令
crates/archilore-library/      SQLite 作品库、导入与导出
crates/archilore-blocks/       章节正文文件
crates/archilore-secrets/      系统钥匙串和厂商元数据
crates/archilore-models/       Rig 厂商客户端、模型列表和连接测试
crates/archilore-narrative/    叙事工具、节奏和润色规则
crates/archilore-agent/        工具回合、上下文和记忆
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [AGENTS.md](AGENTS.md) | 工程约束与质量门禁 |
| [DESIGN.md](DESIGN.md) | 视觉与交互规范 |
| [TODO.md](TODO.md) | 已实现能力、待验项与后续范围 |
| [CHANGELOG.md](CHANGELOG.md) | 未发布版本的变更 |
| [PROJECT-SPEC.md](docs/PROJECT-SPEC.md) | 产品范围与作者场景 |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | 当前服务边界、数据与调用路径 |
| [PAGE-STRUCTURE.md](docs/PAGE-STRUCTURE.md) | 界面入口、组件与状态 |
| [COMPONENT-GUIDELINES.md](docs/COMPONENT-GUIDELINES.md) | 组件、类型、交互与无障碍 |
| [DEVELOPMENT.md](docs/DEVELOPMENT.md) | 开发和测试 |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | 构建与本地安装包 |
| [REGISTRY.md](docs/REGISTRY.md) | 构建产物与分发状态 |
| [MIGRATION.md](docs/MIGRATION.md) | 桌面迁移契约对照 |
| [MIGRATION-ACCEPTANCE.md](docs/MIGRATION-ACCEPTANCE.md) | 2026-10-29 验收证据和限制 |
| [AGENT_SYSTEM.md](docs/specs/AGENT_SYSTEM.md) | Rig 回合、工具与暂停续写 |
| [CONTEXT_WINDOW_GOVERNANCE.md](docs/specs/CONTEXT_WINDOW_GOVERNANCE.md) | 模型预算、折叠与超限重试 |
| [MEMORY_SYSTEM.md](docs/specs/MEMORY_SYSTEM.md) | 当前记忆来源与摘要写回 |
| [SECURITY.md](docs/specs/SECURITY.md) | 密钥、请求数据和本地权限边界 |

## 许可证

MIT

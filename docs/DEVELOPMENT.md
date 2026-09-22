# Archilore 开发指南

## 环境要求

| 工具 | 版本 | 用途 |
|:---|:---|:---|
| Node.js | >= 20.0.0 | 运行时 |
| pnpm | >= 9.0.0 | 包管理 |
| Git | >= 2.40 | 版本控制 |

## 快速开始

```bash
# 克隆项目
git clone https://github.com/dxc111/archilore.git
cd archilore

# 安装依赖
pnpm install

# 启动开发模式 (Electron + Vite HMR)
pnpm dev
```

## 项目结构

```
src/
├── main/           # Electron 主进程 (Node.js)
│   ├── index.ts    # 主进程入口、窗口管理
│   ├── ipc/        # IPC 处理器
│   ├── agent/      # Pi Agent 微内核
│   ├── storage/    # 本地数据库与文件存储
│   ├── security/   # BYOK + E2EE
│   └── export/     # 导出引擎
│
├── renderer/       # Electron 渲染进程 (React)
│   ├── main.tsx    # React 入口
│   ├── App.tsx     # 根组件
│   ├── components/ # UI 组件
│   ├── stores/     # Zustand 状态管理
│   └── hooks/      # React Hooks
│
├── preload/        # Electron Preload
│   └── index.ts    # contextBridge API 暴露
│
└── shared/         # 主进程/渲染进程共享代码
    ├── types/      # TypeScript 类型定义
    └── constants.ts # IPC 通道等常量

tests/              # 单元测试与质量验证
├── unit/           # Vitest 单元测试 (*.test.ts)
└── e2e/            # Playwright 端到端测试

drizzle/            # Drizzle ORM 迁移产物
```

## 开发命令

```bash
pnpm dev          # 启动开发模式
pnpm build        # 构建生产版本
pnpm preview      # 预览构建结果
pnpm typecheck    # TypeScript 类型检查
pnpm lint         # ESLint 检查
pnpm lint:fix     # ESLint 自动修复
pnpm format       # Prettier 格式化
pnpm test         # 运行单元测试
pnpm test:watch   # 测试监听模式
pnpm test:e2e     # 端到端测试
pnpm build:mac    # 打包 macOS 应用
```

### 编码规范

#### TypeScript & 质量门禁
- 严格模式 (`strict: true`)
- 所有函数参数和返回值必须有明确类型注解
- 优先使用 `interface` 而非 `type`（除非需要联合类型）
- **禁止使用 `any`**，使用 `unknown` 配合类型守卫（Type Guard）或 Zod / TypeBox 校验
- 任何提交前必须保证 `pnpm run typecheck`（包含 `typecheck:node` 与 `typecheck:web`）双向零错误

#### 数据持久层规范 (Drizzle ORM)
- **绝对禁止在业务代码中手写原生裸露的 SQL 字符串**
- 所有表结构与关联必须定义在 `src/main/storage/schema/*.ts` 中
- 增删改查统一使用 Drizzle ORM 链式查询构建器（如 `db.select().from(projects).where(...)`）
- 逻辑删除字段统一命名为 `deleted_at`，业务查询必须默认增加 `isNull(table.deletedAt)` 过滤
- 数据库结构变更须在 `src/main/storage/database.ts` 的 `initializeSchema` 中实现幂等安全的增量探测与平滑更新

#### UI/UX 与交互法则
- 严格遵循 **Steve Schoger & Adam Wathan《Refactoring UI》** 法则与 `AGENTS.md` 规范
- 默认首屏禁止自动弹出 Modal 弹窗
- 所有 Popover 与 Modal 必须支持点击 Backdrop / 外部区域自闭
- 严禁使用粗暴响应式类（如 `hidden 2xl:flex`）隐藏核心编辑或排版操作
- 侧边栏与面板必须支持拖拽调整大小（`PanelResizer`）

#### React
- 函数组件 + Hooks
- 组件文件使用 `.tsx` 扩展名
- 一个文件一个组件（除非是紧密相关的小组件）
- Props 使用 interface 定义

#### IPC 通信
- 所有 IPC 通道名必须在 `src/shared/constants.ts` 集中定义
- 渲染进程仅通过 `window.api.*` 强类型接口调用
- 主进程 handler 中必须验证参数类型，返回标准化响应

#### Git 提交规范
```
<type>(<scope>): <subject>

type: feat | fix | docs | style | refactor | test | chore
scope: agent | editor | outline | memory | export | security | ui | storage
```

## 底层原生模块说明 (Apple Silicon / x86_64)

本项目使用了 C++ 原生驱动 `better-sqlite3`。若在 macOS 上切换了不同架构的 Node 运行时（例如从 arm64 切换到 x64 Rosetta，或在不同 CI 环境运行）：
```bash
# 重新为当前 Node 架构编译 better-sqlite3 原生模块
pnpm rebuild better-sqlite3
```
在编写针对底层存储的纯逻辑单元测试时，优先在测试套件中提供轻量内存状态机模拟，彻底隔离原生 C++ 驱动与平台差异。

> 💡 更多非可协商约束与反模式黑名单，请参阅根目录权威宪章 [AGENTS.md](../AGENTS.md)。


## 调试

### 主进程调试
- VS Code: 使用 Electron 调试配置
- 日志: 使用结构化日志，避免 `console.log`

### 渲染进程调试
- 开发模式自动打开 DevTools
- React DevTools 扩展自动加载
- Zustand DevTools 通过 `devtools` 中间件

### IPC 调试
- 开发模式下 IPC 消息自动记录到控制台
- 使用 Electron DevTools 的 IPC 面板

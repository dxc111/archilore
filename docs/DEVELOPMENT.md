# ArchiLore 开发指南

## 环境要求

| 工具 | 版本 | 用途 |
|:---|:---|:---|
| Node.js | >= 20.0.0 | 运行时 |
| pnpm | >= 9.0.0 | 包管理 |
| Git | >= 2.40 | 版本控制 |

## 快速开始

```bash
# 克隆项目
git clone <repo-url>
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

## 编码规范

### TypeScript
- 严格模式 (`strict: true`)
- 所有函数参数和返回值必须有类型注解
- 优先使用 `interface` 而非 `type`（除非需要联合类型）
- 禁止使用 `any`，使用 `unknown` + 类型守卫

### React
- 函数组件 + Hooks
- 组件文件使用 `.tsx` 扩展名
- 一个文件一个组件（除非是紧密相关的小组件）
- Props 使用 interface 定义

### IPC 通信
- 所有 IPC 通道名定义在 `src/shared/constants.ts`
- 渲染进程仅通过 `window.api.*` 调用
- 主进程 handler 中必须验证参数类型

### Git 提交规范
```
<type>(<scope>): <subject>

type: feat | fix | docs | style | refactor | test | chore
scope: agent | editor | outline | memory | export | security | ui
```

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

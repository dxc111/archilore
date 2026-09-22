# Archilore (筑界) — 构建、校验与分发说明

本文档详细规范 Archilore (筑界) 桌面端应用程序（基于 Electron 33 + React 19 + Node.js 22）的完整构建生命周期、质量门禁、原生模块编译、多平台分发打包以及发布验证流程。

---

## 1. 构建产物概览

Archilore 采用 **electron-vite** 作为构建编排工具，统一驱动双进程（主进程 Main Process、渲染进程 Renderer Process）与预加载桥接（Preload Script）的三通道独立转译与打包。

### 1.1 electron-vite 编译流程

```mermaid
flowchart LR
    subgraph Source["源码目录 (src/)"]
        M["src/main/<br/>(Node.js / TypeScript)"]
        P["src/preload/<br/>(contextBridge)"]
        R["src/renderer/<br/>(React 19 / Vite / Tailwind)"]
    end

    subgraph Build["electron-vite build"]
        BM["main: rollup + externalizeDeps"]
        BP["preload: rollup + externalizeDeps"]
        BR["renderer: vite build + react()"]
    end

    subgraph Output["构建产物目录 (out/)"]
        OM["out/main/index.js"]
        OP["out/preload/index.js"]
        OR["out/renderer/<br/>(index.html + assets)"]
    end

    M --> BM --> OM
    P --> BP --> OP
    R --> BR --> OR
```

1. **主进程 (Main Process - `src/main`)**
   - 目标运行时：Node.js 22 (Electron 33 内置)。
   - 使用 `externalizeDepsPlugin()` 自动外置 `node_modules` 依赖（如 `better-sqlite3`、`electron`、`@earendil-works/pi-agent-core` 等），防止将原生 C++ 绑定或庞大运行时内联至单一 bundle 中。
   - 解析别名：`@shared` 指向 `src/shared`。
   - 编译产物输出至 `out/main/index.js`，与 `package.json` 中的 `"main": "./out/main/index.js"` 对齐。

2. **预加载脚本 (Preload - `src/preload`)**
   - 运行在拥有受限 Node.js 能力的隔离沙箱中。
   - 编译产物输出至 `out/preload/index.js`。
   - 负责通过 `contextBridge.exposeInMainWorld('api', ...)` 向渲染进程安全注入强类型 IPC 通信通道与安全 API。

3. **渲染进程 (Renderer Process - `src/renderer`)**
   - 纯前端单页应用（SPA），基于 React 19、Tailwind CSS 3.4 与 TipTap 2.9 富文本引擎。
   - 由 Vite 直接打包，处理 TSX 转译、CSS 提取（PostCSS/Tailwind）与静态资源哈希。
   - 解析别名：`@shared` 与 `@renderer`。
   - 编译产物输出至 `out/renderer/`（包含入口 `index.html` 以及 `assets/` 静态分块）。

### 1.2 输出目录 `out/` 结构

执行 `pnpm run build` 成功后，生成的 `out/` 目录结构如下：

```
out/
├── main/
│   ├── index.js                  # 主进程入口编译产物
│   └── index.js.map              # SourceMap 调试文件 (开发/构建配置)
├── preload/
│   ├── index.js                  # 预加载脚本
│   └── index.js.map
├── renderer/
│   ├── index.html                # 渲染进程宿主 HTML
│   └── assets/                   # 前端 JS/CSS 拆包产物
│       ├── index-[hash].js
│       ├── index-[hash].css
│       └── ...
├── tsconfig.node.tsbuildinfo      # 增量编译缓存 (Node 端)
└── tsconfig.web.tsbuildinfo       # 增量编译缓存 (Web 端)
```

> [!NOTE]
> `out/` 目录仅作为 Electron 应用加载本地静态代码的生产就绪中间态，多平台可执行安装包分发由 `electron-builder` 进一步基于 `out/` 与外置 `node_modules` 生成至 `dist/` 目录。

---

## 2. 多平台打包

Archilore 使用 **electron-builder** 进行最终安装包打包与代码签名分发。配置集中于 `package.json` 中的 `build` 字段：

```json
"build": {
  "appId": "com.archilore.app",
  "productName": "Archilore",
  "directories": {
    "buildResources": "resources"
  },
  "mac": {
    "icon": "resources/icon.icns",
    "category": "public.app-category.productivity"
  },
  "win": {
    "icon": "resources/icon.png"
  },
  "linux": {
    "icon": "resources/icon.png"
  }
}
```

### 2.1 平台打包命令与目标格式

| 目标平台 | 打包命令 | 产物格式 | 核心配置与标识 | 产物输出路径 |
| :--- | :--- | :--- | :--- | :--- |
| **macOS** | `pnpm build:mac` | `.dmg`, `.zip`, `.app` | `appId: com.archilore.app`<br/>`category: public.app-category.productivity`<br/>图标: `resources/icon.icns` | `dist/Archilore-*.dmg`<br/>`dist/mac/Archilore.app` |
| **Windows** | `pnpm build:win` | `.exe` (NSIS 安装包), portable zip | 图标: `resources/icon.png` (512x512 PNG)<br/>支持一键安装与静默升级 | `dist/Archilore Setup *.exe` |
| **Linux** | `pnpm build:linux` | `.AppImage`, `.deb` | 图标: `resources/icon.png`<br/>标准 XDG 桌面分类 (Office / Utility) | `dist/Archilore-*.AppImage`<br/>`dist/Archilore-*.deb` |

### 2.2 资源目录说明 (`resources/`)

`resources/` 目录作为 `buildResources` 根目录，存放构建所需的平台图标与品牌资产：

```
resources/
├── icon.icns             # macOS 专有多分辨率应用图标 (包含 16x16 到 1024x1024 图标层)
├── icon.png              # Windows / Linux 基础高清图标 (512x512 PNG)
├── icon.iconset/         # macOS 图标源图集 (便于生成更新 .icns)
└── brand-concepts/       # 筑界品牌矢量原稿与设计规范资产
```

> [!IMPORTANT]
> - macOS 构建产物严禁缺失 `resources/icon.icns`，否则构建将在打包阶段抛出资产未命中错误。
> - macOS 应用类别固定声明为 `public.app-category.productivity`（生产力工具），确保符合 App Store 与 macOS Launchpad / Dock 默认分组行为。

---

## 3. 质量门禁检查清单

为保障生产环境交付的绝对稳定性，在执行任何正式平台打包前，**必须**在根目录下按顺序运行质量门禁三连检，且全部返回状态码 0：

```bash
pnpm run typecheck    # 1. TypeScript 双向零错误 (Node 端 + Web 端)
pnpm test             # 2. 单元测试全量通过 (Vitest 单进程严格模式)
pnpm run build        # 3. 生产构建校验 (electron-vite 零告警完整转译)
```

### 3.1 质量门禁分项校验细则

```mermaid
flowchart TD
    Start["开始打包前校验"] --> Step1["pnpm run typecheck"]
    Step1 -->|检查失败: 类型不匹配/裸any| Fix1["修复 TS 类型注解与声明"] --> Step1
    Step1 -->|检查通过| Step2["pnpm test"]
    Step2 -->|测试失败: 断言异常/内存泄露| Fix2["修复单元测试与业务逻辑"] --> Step2
    Step2 -->|全量绿灯| Step3["pnpm run build"]
    Step3 -->|编译失败: 依赖解析/语法错误| Fix3["检查 vite/rollup 配置与别名"] --> Step3
    Step3 -->|构建成功 (out/ 完整)| Ready["通过门禁，进入打包发布环节"]
```

1. **`pnpm run typecheck`**
   - 内部串联执行：
     - `typecheck:node`: `tsc --noEmit -p tsconfig.node.json`（严格检查主进程与 Preload 类型）。
     - `typecheck:web`: `tsc --noEmit -p tsconfig.web.json`（严格检查渲染进程与 React 19 组件类型）。
   - **红线要求**：禁止任何隐式或显式 `any`；所有 IPC 通道必须在 `src/shared/` 中具备完整契约；禁止存在未闭合的类型定义。

2. **`pnpm test`**
   - 执行 `vitest run --poolOptions.forks.singleFork`。
   - 使用单进程 fork 模式，确保 SQLite 内存数据库与原生句柄测试不会因多进程争用产生死锁或文件锁冲突。
   - 核心保障模块：
     - Drizzle ORM 数据持久层迁移与 CRUD
     - BYOK 密钥管理与 safeStorage 模拟
     - Attention Sinks 上下文装配与动态剪枝算法
     - L0~L3 分层记忆治理管道

3. **`pnpm run build`**
   - 验证 Rollup 与 Vite 打包管线对于 `@shared` 等路径别名解析正常。
   - 确保主进程代码没有误引入浏览器特有 API（如 `window`、`localStorage`）。
   - 确保渲染进程代码未误打包 Node.js 原生模块（如 `better-sqlite3`、`fs`）。

---

## 4. 原生模块处理

Archilore 的本地持久层基于 SQLite 高性能 C++ 驱动 `better-sqlite3` 与 Drizzle ORM。由于原生模块包含编译生成的二进制共享库（`.node` 文件），其编译所使用的 **Node ABI (Application Binary Interface) 版本** 必须与 Electron 宿主内置的 Node.js ABI 严格一致，不能使用宿主系统全局 Node.js 的 ABI。

### 4.1 自动重编译机制 (`postinstall`)

在 `package.json` 中配置了标准生命周期钩子：

```json
"scripts": {
  "postinstall": "electron-builder install-app-deps",
  "rebuild:better-sqlite3": "PYTHON=/usr/bin/python3 electron-builder install-app-deps --arch arm64"
}
```

- **`postinstall`**：每当运行 `pnpm install` 安装或更新依赖后，`electron-builder install-app-deps` 会被自动触发。它会读取当前安装的 Electron 版本（例如 Electron 33），下载对应平台的 Node-API 头文件，并就地将 `better-sqlite3` 重新编译为适配 Electron 架构的 `.node` 模块。
- **`pnpm.onlyBuiltDependencies` 安全白名单**：
  ```json
  "pnpm": {
    "onlyBuiltDependencies": [
      "electron",
      "better-sqlite3"
    ]
  }
}
  ```
  pnpm 9+ 默认拦截未知构建脚本，该配置明确授权 `electron` 与 `better-sqlite3` 执行编译生命周期脚本，避免因安全沙箱拦截导致原生模块未构建。

### 4.2 Apple Silicon (macOS arm64) 编译处理

在 macOS M 系列芯片上构建时，如果遭遇 Node-Gyp 找不到 Python 运行时或编译目标架构不匹配，运行专用修复命令：

```bash
pnpm rebuild:better-sqlite3
```

该命令显式指定 `PYTHON=/usr/bin/python3` 并锁定 `--arch arm64`，确保编译出的 `better_sqlite3.node` 与 macOS Apple Silicon 架构完全匹配。

---

## 5. 版本号管理

Archilore 严格遵循 [语义化版本规范 (SemVer 2.0.0)](https://semver.org/lang/zh-CN/) 进行版本迭代与发布标识。

### 5.1 当前版本与状态

- **当前版本**：`0.1.0` (Pre-release / 内部里程碑)
- **版本定义**：`MAJOR.MINOR.PATCH`
  - `MAJOR`：架构级不兼容重构（如底层存储格式彻底重做）。
  - `MINOR`：新增向后兼容的业务特性（如新增大模型服务商支持、新增图谱视图模式）。
  - `PATCH`：向后兼容的缺陷修复与体验优化。
  - 预发布标签格式：`0.1.0-alpha.1`、`0.1.0-beta.1`、`0.1.0-rc.1`。

### 5.2 版本更新位置

当准备发布新版本时，必须在以下文件中同步更新版本号：

1. **`package.json`**：
   ```json
   {
     "name": "archilore",
     "version": "0.1.0"
   }
   ```
   `electron-builder` 在打包时会自动提取此处的 `version` 并写入各平台的元数据文件（macOS `Info.plist`、Windows 可执行文件详情等）。

2. **`CHANGELOG.md`**：
   在更新日志顶部归档本次发布的版本号与发布日期，按照 `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security` 六项进行规范归纳。

---

## 6. 发布检查清单

在正式打标签并向创作者分发二进制安装包前，发布责任人必须逐项核对并确认完成以下 Checklist：

- [ ] **更新 CHANGELOG.md**：所有自上一版本以来的新增特性、UI 优化、修复及已知问题均已记录完毕。
- [ ] **确认 package.json version**：版本号已符合 SemVer 推进，且无脏版本后缀。
- [ ] **执行质量门禁三连检**：
  - [ ] `pnpm run typecheck` 零错误输出。
  - [ ] `pnpm test` 单元测试 100% 通过。
  - [ ] `pnpm run build` 成功生成 `out/main`, `out/preload`, `out/renderer`。
- [ ] **运行平台打包命令**：
  - macOS: `pnpm build:mac`
  - Windows: `pnpm build:win`
  - Linux: `pnpm build:linux`
- [ ] **验证产物可正常安装启动**：
  - 在干净的沙盒或测试机器上挂载安装包（如 macOS 打开 DMG 拖拽至 Applications）。
  - 启动应用，确认无白屏错误、无 DevTools 顶层未捕获异常。
- [ ] **检查 safeStorage 密钥加解密正常**：
  - 在设置面板中配置 API Key（如 Anthropic / DeepSeek / OpenAI）。
  - 重启应用，验证系统级密钥凭据可正常解密载入，测试 API 连通性通过。
- [ ] **测试 better-sqlite3 原生模块在目标平台运行正常**：
  - 新建 IP 宇宙 (Workspace) 与故事作品 (Project)。
  - 检查应用数据目录下 `archilore.db` 正常创建，增删改查无 native crash。
  - 触发一次大纲拖拽与文档保存，确保 Drizzle ORM 数据持久化幂等落盘。

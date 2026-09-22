# Archilore (筑界) — 项目构建与部署说明

> **适用版本**：v0.1.0  
> **技术架构**：Electron 33 + React 19 + TipTap 2.9 + Tailwind CSS 3.4 + Zustand 5 + Drizzle ORM + better-sqlite3  
> **包管理器**：`pnpm` (>= 9.0.0)  
> **构建系统**：`electron-vite` (v2.3+) + `electron-builder` (v25.1+)

本文档面向工程团队，详细阐述 Archilore (筑界) 桌面端应用程序的本地构建、平台分发打包、代码签名公证规划、CI/CD 自动化流水线及运行环境配置。

---

## 1. 构建流程详解

Archilore 采用现代化的两阶段构建体系：首先通过 [electron-vite](electron.vite.config.ts) 完成 TypeScript 源码转译与 Webpack-free 快速打包，随后借助 `electron-builder` 封装各目标操作系统的可执行安装包。

### 1.1 开发构建

开发模式下启用 Vite 高性能热模块替换 (HMR) 与 Electron 主进程自动重载：

```bash
# 启动开发环境（主进程 + Preload + 渲染进程 HMR）
pnpm dev              # 底层执行: electron-vite dev

# 启动本地预览（用于在打包前验证生产模式产物的运行表现）
pnpm preview          # 底层执行: electron-vite preview
```

- **主进程 (Main Process)**：监听 `src/main/**/*.ts` 变更，利用 Rollup 快速重新编译并重启主进程。
- **预加载脚本 (Preload Script)**：监听 `src/preload/**/*.ts` 变更，重新生成 Preload bundle 并触发页面重载。
- **渲染进程 (Renderer Process)**：基于 Vite 的 ESM 机制实现秒级 React Fast Refresh 热重载。

### 1.2 生产构建

生产编译通过统一命令执行代码检查、压缩混淆与资源优化：

```bash
# 执行完整项目的生产编译
pnpm build            # 底层执行: electron-vite build
```

在执行 `pnpm build` 之前，建议先运行类型检查门禁：

```bash
# 双端类型校验（必须零错误）
pnpm typecheck        # 包含 typecheck:node 与 typecheck:web
```

#### 构建产物输出结构

编译产物将集中输出至根目录下的 `out/` 文件夹：

```
out/
├── main/
│   ├── index.js          # 主进程 CommonJS/ESM 打包文件
│   └── index.js.map      # Source Map（仅在调试模式输出）
├── preload/
│   ├── index.js          # contextBridge 预加载暴露脚本
│   └── index.js.map
└── renderer/
    ├── index.html        # 渲染进程 HTML 宿主入口
    └── assets/           # React 打包产物 (JS/CSS/SVG/字体)
```

| 输出目录 | 职责与技术说明 |
| :--- | :--- |
| `out/main/` | Electron 主进程打包产物，集成 Node.js 运行时、文件系统 IPC、Pi Agent 调度内核与 Drizzle ORM 驱动 |
| `out/preload/` | 预加载脚本，向渲染进程仅暴露受限且经过安全验证的 `window.api` 接口 |
| `out/renderer/` | React 19 单页应用 (SPA) 生产包，应用 Tailwind CSS 3.4 摇树优化与静态资源指纹哈希 |

### 1.3 平台打包

平台打包脚本在调用 `electron-builder` 前会自动串联执行 `pnpm build`，确保打包使用的产物始终为最新状态：

```bash
# 打包 macOS 版本 (.dmg 安装镜像与 .zip 便携包)
pnpm build:mac        # 底层执行: pnpm run build && electron-builder --mac

# 打包 Windows 版本 (.exe 安装程序与 NSIS 引导包)
pnpm build:win        # 底层执行: pnpm run build && electron-builder --win

# 打包 Linux 版本 (.AppImage 免安装包与 .deb Debian/Ubuntu 软件包)
pnpm build:linux      # 底层执行: pnpm run build && electron-builder --linux
```

打包成功后，平台安装包默认输出至根目录的 `dist/` 目录中。

---

## 2. Electron Builder 配置

项目的打包元数据与多平台配置集中定义于 [package.json](package.json) 的 `build` 字段中：

```json
{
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
}
```

### 配置要素详表

| 配置项 | 设定值 | 说明 |
| :--- | :--- | :--- |
| `appId` | `com.archilore.app` | 应用全局唯一标识符（Bundle Identifier） |
| `productName` | `Archilore` | 操作系统与用户界面展示的应用正式名称 |
| `directories.buildResources` | `resources` | 构建所需资源目录，包含图标、安装背景图、协议文件等 |
| **macOS 配置** | | |
| `mac.icon` | `resources/icon.icns` | macOS 专用多尺寸 Apple Icon Image (`.icns`) |
| `mac.category` | `public.app-category.productivity` | 生产力工具分类（用于 Launchpad 与 App Store 元数据分类） |
| `mac.target` | `["dmg", "zip"]` | 默认生成 DMG 拖拽安装镜像与便于解压的 ZIP 包 |
| **Windows 配置** | | |
| `win.icon` | `resources/icon.png` | 256x256 高分辨率图标文件 |
| `win.target` | `["nsis", "portable"]` | 默认生成 NSIS 安装向导程序与便携版单执行文件 |
| **Linux 配置** | | |
| `linux.icon` | `resources/icon.png` | 512x512 PNG 图标 |
| `linux.target` | `["AppImage", "deb"]` | 提供泛发行版兼容的 AppImage 与主流 Debian 体系 deb |

### 原生 C++ 依赖联动配置

Archilore 的底层数据持久层基于高性能 C++ 原生模块 `better-sqlite3`。为了在安装与打包时正确编译原生动态库，[package.json](package.json) 中配置了专用钩子与白名单：

```json
{
  "scripts": {
    "postinstall": "electron-builder install-app-deps",
    "rebuild:better-sqlite3": "PYTHON=/usr/bin/python3 electron-builder install-app-deps --arch arm64"
  },
  "pnpm": {
    "onlyBuiltDependencies": [
      "electron",
      "better-sqlite3"
    ]
  }
}
```

- `postinstall`: 依赖安装后自动触发 `electron-builder install-app-deps`，针对当前的 Electron 预置 ABI 重新链接原生库。
- `pnpm.onlyBuiltDependencies`: pnpm 安全策略白名单，明确授权 `electron` 和 `better-sqlite3` 运行原生构建脚本。

---

## 3. 代码签名与公证（计划中）

为了保障软件供应链安全，并避免操作系统对未信任软件的安全拦截（如 macOS Gatekeeper 拦截、Windows Defender SmartScreen 阻止运行），以下代码签名与公证方案纳入投产前路线图：

### 3.1 macOS 代码签名与公证

```mermaid
flowchart LR
    Build[构建产物: Archilore.app] --> Sign[Apple Developer 证书签名]
    Sign --> Harden[启用 Hardened Runtime]
    Harden --> Notary[提交 Apple Notary Service 公证]
    Notary --> Staple[xcrun stapler 装订票据]
    Staple --> DMG[打包生成可分发 DMG]
```

#### 实施要求：
1. **开发者证书 (Developer ID Application)**：使用组织级别 Apple Developer Program 证书进行二进制签名。
2. **强化运行时 (Hardened Runtime)**：启用 `hardenedRuntime: true`，防范运行时内存代码注入。
3. **权利清单 (Entitlements)**：配置 `entitlements.mac.plist`，开放安全的最小系统权限（如音频、外置存储访问）。
4. **Apple 公证 (Notarization)**：
   - 通过 `@electron/notarize` 插件在打包末期自动将打包物上传至 Apple 公证服务；
   - 依赖环境变量：`APPLE_ID`、`APPLE_APP_SPECIFIC_PASSWORD`、`APPLE_TEAM_ID`；
   - 成功后自动执行 `stapler`，确保断网环境亦可通过 Gatekeeper 校验。

### 3.2 Windows 代码签名

#### 实施要求：
1. **数字证书类型**：采购由受信任 CA（如 DigiCert、Sectigo）颁发的代码签名证书（推荐 EV 代码签名证书以即时建立 SmartScreen 声誉）。
2. **签名工具与集成**：
   - 使用微软标准 `signtool.exe` 或现代化云端 HSM 方案（如 Azure Trusted Signing / Google Cloud KMS）；
   - `electron-builder` 中配置 `win.sign` 钩子与时间戳服务器（RFC 3161 兼容，例如 `http://timestamp.digicert.com`）；
   - 环境变量注入：`WIN_CSC_LINK`（证书 PFX/PKCS#12 编码）与 `WIN_CSC_KEY_PASSWORD`。

### 3.3 签名与公证能力矩阵

| 平台 | 目标证书 | 安全机制 | 预期用户体验 |
| :--- | :--- | :--- | :--- |
| **macOS** | Developer ID Application | Hardened Runtime + Notarization | 双击平滑打开，无“无法验证开发者”弹窗 |
| **Windows** | EV Code Signing Certificate | Authenticode + SmartScreen 认证 | 屏蔽 Windows 蓝底 SmartScreen 警告 |
| **Linux** | GPG 密钥签名 | Checksum / GPG Sign 发布 | 用户通过 sha256sum 或 PPA 源验证完整性 |

---

## 4. 自动更新策略（计划中）

Archilore 定位为专业的长篇叙事创作工作台，保持本地无打扰、可控且低带宽占用的静默更新至关重要。

### 4.1 技术方案与更新架构

- **核心库**：集成官方成熟的 `electron-updater`。
- **差异化分块更新 (Differential Update)**：
  - 基于 `.blockmap` 索引机制；
  - 当新版本发布时，客户端仅下载发生变更的文件块（通常仅需下载几 MB 至十几 MB 的差量补丁），无需重复下载高达 ~150MB 的完整安装包，极大节省分发带宽与用户等待时间。

### 4.2 更新渠道 (Release Channels)

| 渠道标识 | 目标受众 | 触发时机 | 稳定性等级 |
| :--- | :--- | :--- | :--- |
| `stable` | 正式版全体创作者 | 经全量测试回归通过的月度/双周正式版本 | 高（生产级可用） |
| `beta` | 核心体验用户 / 先锋读者 | 包含实验性功能（如新型 Agent 调度逻辑）的预发布版本 | 中（需保留降级机制） |

### 4.3 分发源配置与生命周期

更新元数据托管策略：
- **方案 A（开源/公测期）**：直接托管于 GitHub Releases，由 `electron-builder` 自动生成 `latest-mac.yml` / `latest.yml` 并在打包后一键发布。
- **方案 B（自建私有源）**：通过 S3 兼容对象存储（如 Cloudflare R2 / AWS S3 / MinIO）+ CDN 提供高可用、低延迟的境内外加速下载。

#### 更新状态流转：
```mermaid
stateDiagram-v2
    [*] --> Idle: 应用启动
    Idle --> Checking: 触发后台静默检查 (check)
    Checking --> UpToDate: 无新版本
    UpToDate --> Idle
    Checking --> Downloading: 探测到新版本，下载差异包 (download)
    Downloading --> Downloaded: 校验 SHA512 签名完成
    Downloaded --> PromptUser: Toast 提示创作者“更新已就绪”
    PromptUser --> QuitAndInstall: 用户点击重启或下次启动时应用
```

---

## 5. CI/CD 流水线（建议）

推荐基于 GitHub Actions 构建跨平台自动化测试与发布流水线，确保多平台二进制构建的可复现性。

### 建议的工作流定义文件 (`.github/workflows/release.yml`)

```yaml
name: Archilore CI/CD Pipeline

on:
  push:
    branches: [main]
    tags:
      - 'v*.*.*'
  pull_request:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  # 阶段 1：质量门禁（类型安全与单元测试）
  quality-gate:
    name: Quality Check & Tests
    runs-on: macos-latest
    steps:
      - name: Checkout Source Code
        uses: actions/checkout@v4

      - name: Setup Node.js Environment
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Setup pnpm
        uses: pnpm/action-setup@v3
        with:
          version: 9

      - name: Get pnpm Store Directory
        shell: bash
        run: echo "STORE_PATH=$(pnpm store path --silent)" >> $GITHUB_ENV

      - name: Setup pnpm Cache
        uses: actions/cache@v4
        with:
          path: ${{ env.STORE_PATH }}
          key: ${{ runner.os }}-pnpm-store-${{ hashFiles('**/pnpm-lock.yaml') }}
          restore-keys: |
            ${{ runner.os }}-pnpm-store-

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile

      - name: Static Typecheck
        run: pnpm run typecheck

      - name: Run Unit Tests
        run: pnpm test

  # 阶段 2：跨平台矩阵构建打包
  build-and-release:
    name: Build & Package (${{ matrix.target.os }})
    needs: quality-gate
    if: startsWith(github.ref, 'refs/tags/v')
    strategy:
      fail-fast: false
      matrix:
        target:
          - os: macos-latest
            build_cmd: pnpm build:mac
          - os: windows-latest
            build_cmd: pnpm build:win
          - os: ubuntu-latest
            build_cmd: pnpm build:linux
    runs-on: ${{ matrix.target.os }}
    steps:
      - name: Checkout Source Code
        uses: actions/checkout@v4

      - name: Setup Node.js Environment
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Setup pnpm
        uses: pnpm/action-setup@v3
        with:
          version: 9

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile

      - name: Build Application Bundle
        run: pnpm run build

      - name: Package Platform Binary
        run: ${{ matrix.target.build_cmd }}
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
          # 代码签名密钥（按需注入）
          APPLE_ID: ${{ secrets.APPLE_ID }}
          APPLE_APP_SPECIFIC_PASSWORD: ${{ secrets.APPLE_APP_SPECIFIC_PASSWORD }}
          APPLE_TEAM_ID: ${{ secrets.APPLE_TEAM_ID }}
          WIN_CSC_LINK: ${{ secrets.WIN_CSC_LINK }}
          WIN_CSC_KEY_PASSWORD: ${{ secrets.WIN_CSC_KEY_PASSWORD }}

      - name: Upload Build Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: release-${{ matrix.target.os }}
          path: |
            dist/*.dmg
            dist/*.zip
            dist/*.exe
            dist/*.AppImage
            dist/*.deb
```

---

## 6. 环境变量与配置

Archilore 遵循严格的 **Local-First & BYOK (Bring Your Own Key)** 设计哲学，彻底杜绝传统 SaaS 类应用对中心化服务端运行时的耦合依赖。

### 6.1 零服务端运行时部署
- **纯客户端执行**：应用安装包即为全量运行时，无需部署后台微服务、Node.js 容器或中继集群。
- **本地化存储**：所有的设定集、知识图谱、正文草稿与历史版本均保存在创作者本地 SQLite 数据库及文件目录中。

### 6.2 敏感凭据防护 (safeStorage & 钥匙串)
创作者配置的模型 API Key（如 Anthropic Claude, OpenAI, DeepSeek, 硅基流动等）处理机制：
- **硬件级安全加密**：通过 Electron 主进程原生 [`safeStorage`](src/main/security/keychain.ts) 接口实施加解密。
- **操作系统密钥环绑定**：
  - **macOS**：自动委托至系统 **Keychain (钥匙串访问)**；
  - **Windows**：自动委托至 **DPAPI (Data Protection API)**；
  - **Linux**：委托至 `libsecret` / Secret Service API。
- **内存防护**：凭据仅在发出模型请求的瞬时于主进程受限域内解密，严禁传递至渲染进程或输出至日志。

### 6.3 零环境变量依赖
- 应用**严禁依赖** `.env`、`process.env` 等编译期注入的敏感凭据。
- 所有运行时参数（API 端点地址、模型上下文长度分配、温度系数、暗黑/明亮主题偏好等）均由创作者在应用内**设置中心 (Settings)** 自由调整，并即时写入本地数据库持久化。

---

## 7. 注意事项与排错指南

### 7.1 `better-sqlite3` C++ 原生模块架构适配
`better-sqlite3` 是编译为特定系统架构二进制的原生 Node Addon (.node)。在打包与开发时需特别注意：
1. **架构匹配**：编译所用的 Node.js 架构（x86_64 vs arm64）必须与 Electron 的目标架构严格一致。
2. **Apple Silicon 调试**：
   ```bash
   # 若遇到 ABI 不兼容错误，针对 arm64 重新触发预编译
   pnpm rebuild:better-sqlite3
   ```
3. **隔离策略**：在编写底层单元测试时，遵循 `AGENTS.md` 规范，对涉及原生模块的纯逻辑层提供内存轻量 Mock，隔绝环境变异。

### 7.2 跨平台打包原则
- **避免非原生交叉编译**：尽管 `electron-builder` 在部分 Linux 环境下支持交叉构建 Windows 安装包，但对于包含 C++ 原生模块 (`better-sqlite3`) 的项目，交叉编译极易发生动态链接库缺失或 C Runtime 损坏。
- **标准工作流**：**始终在各操作系统的原生原生环境（或 GitHub Actions 提供的对应平台 Runner）中执行各自平台的打包**。

### 7.3 包体积说明与优化路线
- **基准包体积**：解包安装产物预估约 **~150MB**。此体积由 Electron 33 运行时本身（内置完整的 Chromium 渲染内核 + Node.js 运行时）决定，属于现代桌面应用的正常基线。
- **优化与缓释手段**：
  - **依赖瘦身**：构建配置中通过 `externalizeDepsPlugin()` 严格排除开发期依赖，严防无关开发包进入分发 bundle；
  - **静态资源压缩**：SVG 图标与静态字体资产经过压缩处理；
  - **增量升级**：通过第 4 节规划的 `electron-updater` 分块差异更新机制，将后续升级所需下载体积压缩在 5MB~20MB 以内。

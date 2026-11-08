# Archilore 开发指南

## 环境

| 工具 | 要求 | 用途 |
| --- | --- | --- |
| Node.js | 20 或更新 | 前端开发与构建工具 |
| pnpm | 9 或更新 | JavaScript 依赖和脚本 |
| Rust / Cargo | rustc 1.97 或更新 | Tauri 与服务编译 |
| 当前平台原生工具链 | 按 Tauri 要求安装 | 窗口、WebView、系统库和安装包 |
| Chrome | 浏览器回归需要 | `playwright.config.ts` 使用已安装 Chrome |

Rust 工作区在根目录 `Cargo.toml`。SQLite 使用 `rusqlite` 的 bundled 特性；运行中的桌面服务不依赖 Node。

## 启动

```sh
pnpm install
pnpm dev
```

`pnpm dev` 启动 Tauri，并运行 Vite 开发服务器（端口 1420）。`pnpm dev:web` 只启动前端；完整作品库、对话框、钥匙串和模型功能需要桌面壳。浏览器测试为 IPC 对端提供合成夹具。

目视检查整个界面时，运行 `pnpm dev:web` 后打开 `http://localhost:1420/@fs/<仓库绝对路径>/tests/e2e/app-preview.html`。它用合成作品回应桌面命令：默认显示首页，`?book=1` 直接进入写作工作台，`?empty=1` 模拟首次使用。未模拟的命令会在控制台列出，并返回空列表或空值。

## 质量门禁

遵循 [AGENTS.md](../AGENTS.md) 的质量要求：

```sh
pnpm run typecheck
pnpm test
pnpm run build

# 修改 Rust 时
cargo check -p archilore
cargo test -p <touched-crate>

# 修改编辑器加载、保存、插入或润色路径时
pnpm test:e2e
```

`pnpm test` 运行 Vitest。界面与共享规则在 `tests/unit/`，使用场景评估在 `tests/eval/`；Rust 行为在对应 crate，浏览器回归在 `tests/e2e/`。浏览器用例测试真实 TipTap / React / adapter，不能代替原生手势和系统服务验收。

`package.json` 保留 lint/format 辅助脚本，但当前没有仓库 ESLint 配置，`pnpm lint` 不作为已通过的门禁。类型、测试与构建结果以实际执行为准。

## 修改入口

| 修改类型 | 入口 |
| --- | --- |
| 作品库、表结构、作用域、事务 | `crates/archilore-library` |
| 正文文件 | `crates/archilore-blocks`，调用方通过作品库解析归属 |
| 密钥与厂商配置 | `crates/archilore-secrets` |
| 模型协议、列表、测连 | `crates/archilore-models` |
| 工具、提议、节奏和润色规则 | `crates/archilore-narrative` |
| 回合、上下文和记忆 | `crates/archilore-agent` |
| 窗口、系统命令和权限 | `src-tauri` |
| 界面与桌面契约 | `src/renderer`、`src/shared` |

桌面 API 类型在 `src/renderer/types/desktop.d.ts`；请求和事件名称集中在 `src/shared/constants.ts`。新增命令需要同步 Rust 注册、`build.rs` 权限生成、capability、adapter 和行为测试。动态模型输出在 Rust 服务边界校验。

发布前表结构直接改 `crates/archilore-library/src/schema.sql`，不写升级迁移；结构变化后删除本地开发库（数据根目录下的 `data/archilore.db`）重建，或用 `ARCHILORE_DATA_DIR` 指向新目录。数据库访问走具名函数和绑定参数。模型等待期间不持有数据库锁。具体边界见 [ARCHITECTURE.md](ARCHITECTURE.md)。

组件规范见 [COMPONENT-GUIDELINES.md](COMPONENT-GUIDELINES.md)，产品范围见 [PROJECT-SPEC.md](PROJECT-SPEC.md)。Git 提交需要用户明确授权。

## 调试和隔离验收

开发窗口可使用 WebView 控制台；Rust 命令失败通过 invoke 返回。不要把密钥或用户稿件加入日志和快照。

在 macOS / Linux shell 中可为一次启动指定独立数据根目录：

```sh
ARCHILORE_DATA_DIR="$PWD/.tmp/manual-acceptance/data" pnpm dev
```

它隔离数据库、正文和厂商元数据，不隔离系统钥匙串与 WebView 偏好。重启时继续带上同一变量。使用合成稿件，原生与真实厂商结果单独记录。

打包见 [DEPLOYMENT.md](DEPLOYMENT.md)，已经执行的迁移检查见 [MIGRATION-ACCEPTANCE.md](MIGRATION-ACCEPTANCE.md)。

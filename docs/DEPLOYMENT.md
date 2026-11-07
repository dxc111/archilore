# Archilore 构建与本地安装包

桌面配置在 `src-tauri/tauri.conf.json`，构建脚本在根目录 `package.json`。环境要求见 [DEVELOPMENT.md](DEVELOPMENT.md)。当前没有自动发布流程。

## 构建命令

```sh
pnpm install
pnpm run build       # 前端到 dist/
pnpm build:tauri      # 前端 + 当前系统的 Release 安装包
pnpm build:mac        # macOS 的 App / DMG
pnpm build:win        # 在 Windows 构建
pnpm build:linux      # 在 Linux 构建
```

默认使用当前 Rust host 架构，不自动产生通用二进制或跨平台包。macOS Intel 与 Apple Silicon 需要分别构建/验收；本轮验证的是 Intel x86_64。

Tauri 在打包前执行 `pnpm build:web`，将 `dist/` 嵌入应用。未设置独立 `CARGO_TARGET_DIR` 时，工作区产物在根目录 `target/`。

## macOS 未签名验收包

```sh
pnpm exec tauri build --bundles app,dmg --no-sign
```

已缓存完整依赖时，可以在命令末尾添加 `-- --offline`。产物路径：

- `target/release/bundle/macos/Archilore.app`
- `target/release/bundle/dmg/Archilore_0.1.0_x64.dmg`（本次 Intel 构建）

版本号来自 Tauri 配置，文件名会随版本与目标架构变化。2026-10-29 构建、校验值与原生检查见 [验收记录](MIGRATION-ACCEPTANCE.md)。未签名、未公证产物用于本地验收，不代表正式分发就绪。

## 数据位置

默认根目录由 Tauri `app_data_dir()` 返回，应用标识为 `com.archilore.app`。其下包括：

| 相对数据根目录 | 内容 |
| --- | --- |
| `data/archilore.db` | SQLite 作品库 |
| `projects/<projectId>/blocks/<nodeId>.json` | 章节正文 |
| `provider-meta.json` | 默认模型和端点，不含密钥 |
| `vaults/library/` | 未另选路径时“导出为文件夹”的目录 |

API Key 使用系统钥匙串同名服务，账户见 [SECURITY.md](specs/SECURITY.md)。用户选择的导出目录可以位于数据根目录以外。

`ARCHILORE_DATA_DIR` 可覆盖本次进程的数据根目录，用于合成稿件验收。不要把它视为钥匙串或 WebView 偏好的隔离开关。发布前不提供旧库升级，表结构变化后需新建库。

## 发布前尚需验证

- Windows/Linux 原生工具链、安装包、系统钥匙串与写作流程。
- Apple Silicon 原生包及 macOS 手势待验项。
- 签名、公证和实际安装体验。

移动端、自动更新与加密同步另行排期。完整状态见 [TODO.md](../TODO.md)。

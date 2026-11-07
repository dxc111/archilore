# Archilore 安全与隐私边界

模型请求从本机 Rust 服务直连所选厂商或自定义端点。API Key 由用户提供，稿件默认保存在本机；使用云端模型时，本轮正文、对话和相关设定会离开电脑。

## 密钥

用户在设置输入密钥时，输入框会暂存该值，并通过 Tauri 命令发送给 Rust 做测试或保存。保存后由 `archilore-secrets` 写入系统钥匙串；读取密钥只在 Rust 中进行，状态查询不向界面返回已存密钥明文。

| 平台 | keyring 后端 | 验证状态 |
| --- | --- | --- |
| macOS | `apple-native` | 跨进程重启及真实 OpenAI 请求通过 |
| Windows | `windows-native` | 已配置，待实机验证 |
| Linux | `sync-secret-service` + `crypto-rust` | 已配置，需要系统 Secret Service，待实机验证 |

钥匙串服务名是 `com.archilore.app`，账户为 `byok:{规范化厂商名}`。密钥不进入 SQLite、日志或测试快照。`provider-meta.json` 只保存默认模型、端点，以及按模型记录的窗口、token 估算校准值和是否支持工具；临时文件同步后替换，损坏配置不以空值覆盖。

## 模型请求

- 命名厂商使用对应 Rig 客户端；自定义兼容端点使用 OpenAI Chat Completions 协议。
- OpenAI 使用 Responses，测连、普通生成与伴写均显式设置 `store:false`。这项参数不代替厂商本身的数据政策。
- 模型列表、连接测试和普通生成有超时；伴写支持可唤醒取消。
- 服务保留错误状态和可读原因，同时隐藏密钥。动态模型输出在服务边界校验。
- 实际发送目的地由厂商及用户端点配置决定；本地模型是否离线取决于所配置的服务。

## 本地数据与权限

作品库和正文是本地 SQLite / JSON 文件，不是加密数据库。API Key 的系统钥匙串保护不等于正文文件加密。导出为文件夹与其他导出文件同样包含可读稿件。

WebView 通过具名 Tauri 命令访问桌面能力；不打开数据库或传递 SQL。命令清单在 `src/shared/constants.ts`，Rust 注册在 `src-tauri/src/lib.rs`，权限在 `src-tauri/capabilities/default.json`。正文路径由作品库解析，数据库查询使用绑定参数。

CSP 的唯一配置源为 `src-tauri/tauri.conf.json`。脚本限制为应用自身；IPC 连接单独允许。文件选择、保存和导出文件夹路径使用原生对话框或用户明确指定的目录。

`ARCHILORE_DATA_DIR` 只隔离作品库、正文与厂商元数据。系统钥匙串和 WebView 偏好仍使用应用账户，不能据此声明整个用户环境已经隔离。

## 提议和确认

人物、地点与伏笔先生成提议。采纳时再次消歧，人物和关系原子写入。删除工具先返回确认卡；编辑器只在作者插入/采纳时改正文。模型提取的候选记忆不自动成为档案。

## 未实现范围

当前没有加密同步、主密码派生、远端密文存储或冲突合并，界面和桌面接口都不提供同步入口。签名、公证和正式分发也未完成，详见 [验收记录](../MIGRATION-ACCEPTANCE.md)。

# ArchiLore 安全与隐私架构

## 设计原则

1. **零信任**: 云端仅见密文，无论是 LLM 调用还是同步存储
2. **用户主权**: API Key 由用户自备，直连 LLM 官方端点，无中间商
3. **Local-First**: 核心创作功能 100% 离线可用
4. **最小权限**: 渲染进程零 Node.js 权限，所有敏感操作在主进程

## 1. 真·BYOK (Bring Your Own Key) 凭据管理

### 架构

```
用户输入 API Key
  ↓
Electron safeStorage.encryptString(key)
  ↓
系统原生钥匙串存储
  ├── macOS: Keychain
  ├── Windows: DPAPI
  └── Linux: libsecret / Secret Service
  ↓
主进程需要时 safeStorage.decryptString() 取出
  ↓
直接 HTTPS 请求 LLM 官方端点 (api.openai.com 等)
```

### 安全保证

| 属性 | 保证 |
|:---|:---|
| 存储加密 | 系统级硬件/OS 钥匙串加密 |
| 传输安全 | TLS 1.3 直连 LLM 端点 |
| 进程隔离 | 渲染进程无法直接访问 Key |
| 无中间商 | 不经过任何第三方代理服务器 |
| 不持久化明文 | 内存中使用后立即清除 |

## 2. E2EE 零知识加密同步

### 密钥派生

```
用户主密码
  ↓
Argon2id(password, salt, m=64MB, t=3, p=4)
  ↓
Master Encryption Key (MEK)
  ↓
safeStorage.encrypt(MEK) → 存入系统钥匙串
```

**参数选择理由**:
- `m=64MB`: 内存硬度，抵抗 GPU/ASIC 暴力破解
- `t=3`: 3 次迭代，平衡安全与解锁速度
- `p=4`: 4 线程并行，利用多核

### 加密方案

| 组件 | 选择 | 理由 |
|:---|:---|:---|
| 密钥派生 | Argon2id | OWASP 推荐，抗侧信道 |
| 对称加密 | XChaCha20-Poly1305 | 24 字节 nonce 消除重用风险 |
| 实现库 | libsodium (sodium-native) | 久经审计，零依赖 |

### 同步流程

```
本地 CRDT 变更
  ↓
序列化为 CRDT Update Chunk
  ↓
生成 24 字节随机 Nonce
  ↓
XChaCha20-Poly1305.encrypt(chunk, MEK, nonce) → ciphertext
  ↓
SHA-256(ciphertext) → content-addressable blob name
  ↓
PUT /sync/vault/{sha256_hash}.blob → 远端存储
```

### 远端存储视角

远端服务器（WebDAV/S3）仅看到：
- 匿名哈希命名的 `.blob` 文件
- 无文件名、无目录结构、无内容信息
- 纯密文 + nonce + authentication tag

### 冲突解决

- 检测到冲突时自动生成独立副本 (conflict copy)
- 用户可在应用内对比和合并冲突副本
- 不自动覆盖，零数据丢失

## 3. 应用安全配置

### Electron 安全清单

```javascript
// 主窗口配置
{
  webPreferences: {
    sandbox: true,              // ✅ 渲染进程沙箱
    contextIsolation: true,     // ✅ 上下文隔离
    nodeIntegration: false,     // ✅ 禁用 Node 集成
    webSecurity: true,          // ✅ 启用 Web 安全
    allowRunningInsecureContent: false,  // ✅ 禁止不安全内容
  }
}
```

### CSP (Content Security Policy)

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
connect-src 'self';
font-src 'self';
```

### IPC 安全

- 所有 IPC 通道通过 `contextBridge` 白名单暴露
- 渲染进程无法直接调用 `ipcRenderer.send/invoke`
- 参数通过 Zod Schema 验证后才进入主进程处理

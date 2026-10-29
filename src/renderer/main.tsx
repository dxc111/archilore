// ============================================================================
// Archilore — React 渲染进程入口
// ============================================================================

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installTauriApi } from './platform/tauri-api';
import { installDesktopLifecycle } from './platform/desktop-lifecycle';
import { showToast } from './stores/toast.store';
import './index.css';

// 在渲染前安装类型化的 Tauri 桌面接口 window.api
installTauriApi();
void installDesktopLifecycle().catch((error: unknown) => showToast('关闭前保存服务未就绪：' + String(error), 'error'));

// 启动即刻同步暗色模式，杜绝白屏闪烁
try {
  const savedSettings = localStorage.getItem('archilore-typography-settings');
  if (savedSettings) {
    const parsed = JSON.parse(savedSettings);
    if (parsed.state?.paperTheme === 'night') {
      document.documentElement.classList.add('dark');
    }
  }
} catch {
  // 忽略 localStorage 解析异常
}

const root = createRoot(document.getElementById('root')!);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

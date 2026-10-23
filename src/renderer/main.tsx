// ============================================================================
// Archilore — React 渲染进程入口
// ============================================================================

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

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

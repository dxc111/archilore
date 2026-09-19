// ============================================================================
// ArchiLore — 微交互 Toast 容器组件 (ToastContainer)
// 屏幕顶部悬浮胶囊，支持丝滑淡入与自动淡出
// ============================================================================

import React from 'react';
import { useToastStore } from '../../stores/toast.store';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none select-none">
      {toasts.map((toast) => {
        const bgStyles = {
          success: 'bg-gray-900/90 text-white border-gray-700/80 shadow-emerald-500/10',
          info: 'bg-sky-950/90 text-sky-200 border-sky-800/80 shadow-sky-500/10',
          warning: 'bg-amber-950/90 text-amber-200 border-amber-800/80 shadow-amber-500/10',
          error: 'bg-rose-950/90 text-rose-200 border-rose-800/80 shadow-rose-500/10',
        }[toast.type];

        const iconColors = {
          success: 'text-emerald-400',
          info: 'text-sky-400',
          warning: 'text-amber-400',
          error: 'text-rose-400',
        }[toast.type];

        return (
          <div
            key={toast.id}
            onClick={() => dismissToast(toast.id)}
            className={`pointer-events-auto cursor-pointer px-3.5 py-1.5 rounded-full border shadow-xl backdrop-blur-md text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-top-3 duration-200 hover:opacity-80 transition ${bgStyles}`}
          >
            {toast.icon && <span className={`font-bold text-sm ${iconColors}`}>{toast.icon}</span>}
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
};

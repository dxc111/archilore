// ============================================================================
// ArchiLore — Zustand Store: Toast 微反馈系统
// 轻量无干扰的气泡通知与微交互反馈
// ============================================================================

import { create } from 'zustand';

export interface ToastItem {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
  icon?: string;
}

interface ToastState {
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type'], icon?: string, duration?: number) => void;
  dismissToast: (id: string) => void;
}

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  showToast: (message, type = 'success', icon, duration = 2400) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultIcons = {
      success: '✓',
      info: 'ℹ',
      warning: '⚠️',
      error: '✕',
    };

    const newToast: ToastItem = {
      id,
      type,
      message,
      icon: icon || defaultIcons[type],
    };

    // 最多同时保留 3 条 toast
    set((state) => ({
      toasts: [...state.toasts.slice(-2), newToast],
    }));

    if (duration > 0) {
      setTimeout(() => {
        get().dismissToast(id);
      }, duration);
    }
  },

  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));

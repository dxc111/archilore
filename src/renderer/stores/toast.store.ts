// ============================================================================
// Archilore — 消息通知体系 (Sonner 驱动)
// 业界顶尖手势抛掷消除、自动堆叠与主题深度适配
// ============================================================================

import { toast } from 'sonner';

export type ToastType = 'success' | 'info' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  icon?: React.ReactNode;
}

export const showToast = (
  message: string,
  type: ToastType = 'success',
  _icon?: string | React.ReactNode,
  duration: number = 2600
): string | number => {
  const options = {
    duration,
  };

  switch (type) {
    case 'success':
      return toast.success(message, options);
    case 'error':
      return toast.error(message, options);
    case 'warning':
      return toast.warning(message, options);
    case 'info':
    default:
      return toast.info(message, options);
  }
};

// 保持对旧 useToastStore hook 的完全兼容
export const useToastStore = () => ({
  showToast,
  dismissToast: (id: string | number) => toast.dismiss(id),
});

// 右下角通知。文案规则见 docs/COMPONENT-GUIDELINES.md 1.4：成功用「已…」，失败用 showError。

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

/** 取出可读的错误原因。 */
export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : typeof error === 'string' ? error : String(error);

/**
 * 统一的失败通知：标题是「{动作}失败」，原因放在描述里。
 * 例：showError('保存', err) → 「保存失败」+ 原因。
 */
export const showError = (action: string, error?: unknown, duration = 5000): string | number => {
  const reason = error === undefined ? undefined : errorMessage(error);
  return toast.error(`${action}失败`, { description: reason, duration });
};

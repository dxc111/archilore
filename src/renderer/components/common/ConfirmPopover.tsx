// ============================================================================
// Archilore — 通用轻量就近确认气泡组件 (ConfirmPopover)
// 提供高精细度间距、防误触二次确认、就近挂载与全项目一致的视觉体验
// ============================================================================

import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle } from 'lucide-react';

export interface ConfirmPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
  width?: string;
  placement?: 'bottom-end' | 'bottom-start' | 'top-end' | 'top-start';
  anchorCoords?: { x: number; y: number } | null;
}

export const ConfirmPopover: React.FC<ConfirmPopoverProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = '确认删除',
  cancelText = '取消',
  isDanger = true,
  width = 'w-[252px]',
  placement = 'bottom-end',
  anchorCoords,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const placementClass =
    placement === 'bottom-end'
      ? 'right-0 top-full mt-1.5'
      : placement === 'bottom-start'
      ? 'left-0 top-full mt-1.5'
      : placement === 'top-end'
      ? 'right-0 bottom-full mb-1.5'
      : 'left-0 bottom-full mb-1.5';

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* 透明全屏遮罩，支持点击快速安全关闭 */}
          <div
            className="fixed inset-0 z-50 bg-transparent"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          />

          {/* 浮动确认气泡卡片 */}
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: placement.startsWith('top') ? -4 : 4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement.startsWith('top') ? -3 : 3, scale: 0.97 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            style={
              anchorCoords
                ? {
                    position: 'fixed',
                    top: Math.min(anchorCoords.y, window.innerHeight - 200),
                    left: Math.max(12, Math.min(anchorCoords.x, window.innerWidth - 280)),
                  }
                : undefined
            }
            className={`${anchorCoords ? '' : `absolute ${placementClass}`} z-50 ${width} bg-white/98 dark:bg-[#18181b]/98 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 rounded-xl shadow-xl p-3.5 text-left select-none text-xs cursor-default`}
          >
            {/* 顶栏图标与标题 */}
            <div className="flex items-center gap-2 mb-2">
              <div
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                  isDanger
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                    : 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <h4 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                {title}
              </h4>
            </div>

            {/* 描述内容（统一左对齐，去除孤立缩进） */}
            <div className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mb-3">
              {description}
            </div>

            {/* 底部按钮栏（间距对称、高度统一） */}
            <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                {cancelText}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onConfirm();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer shadow-xs ${
                  isDanger
                    ? 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-rose-500/10'
                    : 'btn-primary'
                }`}
              >
                {confirmText}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

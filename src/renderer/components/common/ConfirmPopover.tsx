// ============================================================================
// Archilore — 通用轻量就近确认气泡组件 (ConfirmPopover)
// 提供高精细度间距、防误触二次确认、就近挂载与全项目一致的视觉体验
// ============================================================================

import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../ui';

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
        // 在窗口捕获阶段先拦下，Escape 只关浮窗，不连带关掉所在的弹窗
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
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
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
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
            className={`${anchorCoords ? '' : `absolute ${placementClass}`} ui-popover z-50 ${width} text-left select-none cursor-default`}
          >
            <div className="flex items-start gap-2.5">
              <span
                className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                  isDanger ? 'bg-[var(--danger-soft)] text-[var(--danger-ink)]' : 'bg-[var(--fill-tertiary)] text-[var(--label-secondary)]'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h4 className="ui-popover-title truncate">{title}</h4>
                <div className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--label-secondary)]">{description}</div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
              >
                {cancelText}
              </Button>
              <Button
                size="sm"
                variant={isDanger ? 'danger' : 'primary'}
                onClick={(e) => {
                  e.stopPropagation();
                  onConfirm();
                }}
              >
                {confirmText}
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

// ============================================================================
// Archilore — 现代桌面浮动提示组件 (Tooltip)
// 基于 @floating-ui/react 与 Motion 构建，支持快捷键徽章与自适应边缘翻转
// ============================================================================

import React, { useState } from 'react';
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  useHover,
  useFocus,
  useDismiss,
  useRole,
  useInteractions,
  FloatingPortal,
  Placement,
} from '@floating-ui/react';
import { motion, AnimatePresence } from 'motion/react';

export interface TooltipProps {
  content: React.ReactNode;
  shortcut?: string;
  side?: 'top' | 'right' | 'bottom' | 'left';
  delay?: number;
  children: React.ReactElement<any>;
  className?: string;
  disabled?: boolean;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  shortcut,
  side = 'top',
  delay = 250,
  children,
  className = '',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const placement: Placement = side;

  const { refs, floatingStyles, context } = useFloating({
    open: !disabled && isOpen,
    onOpenChange: (open) => {
      if (!disabled) setIsOpen(open);
    },
    placement,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ fallbackAxisSideDirection: 'start', padding: 8 }),
      shift({ padding: 8 }),
    ],
  });

  const hover = useHover(context, { move: false, delay: { open: delay, close: 50 } });
  const focus = useFocus(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'tooltip' });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    focus,
    dismiss,
    role,
  ]);

  return (
    <>
      {React.cloneElement(
        children,
        getReferenceProps({
          ref: refs.setReference,
          ...children.props,
        })
      )}

      <FloatingPortal>
        <AnimatePresence>
          {isOpen && !disabled && (
            <div
              ref={refs.setFloating}
              style={{ ...floatingStyles, zIndex: 9999 }}
              {...getFloatingProps()}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: side === 'top' ? 2 : side === 'bottom' ? -2 : 0 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                className={`flex items-center gap-1.5 px-2 py-1 bg-gray-900/95 dark:bg-gray-800/95 text-white border border-gray-700/80 shadow-xl rounded-md text-[11px] leading-none pointer-events-none select-none backdrop-blur-sm ${className}`}
              >
                <span>{content}</span>
                {shortcut && (
                  <kbd className="px-1 py-0.5 bg-gray-800 dark:bg-gray-700 text-gray-300 rounded font-mono text-[9px] border border-gray-600/60 shadow-2xs">
                    {shortcut}
                  </kbd>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </>
  );
};

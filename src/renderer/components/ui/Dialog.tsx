import React, { useId, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useDialog } from '../common/useDialog';
import { IconButton } from './Button';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** sm 420 · md 540 · lg 760 · xl 1000 · full 占满窗口 */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  children?: React.ReactNode;
  /** 底部操作区；主按钮放最右 */
  footer?: React.ReactNode;
  footerAlign?: 'end' | 'between';
  /** 标题行右侧、关闭按钮之前的附加控件 */
  headerExtra?: React.ReactNode;
  /** 点遮罩是否关闭，默认关闭 */
  dismissOnScrim?: boolean;
  /** 叠在其他弹窗之上 */
  layer?: 'base' | 'top';
  returnFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  bodyClassName?: string;
  /** 自定义正文容器（例如需要左右分栏时传 false，自己排版） */
  padded?: boolean;
  closeLabel?: string;
  /** 可访问名称与可见标题不同时使用；默认取标题 */
  ariaLabel?: string;
  /** 进行中、暂不允许关闭时禁用关闭按钮 */
  closeDisabled?: boolean;
}

/** 统一弹窗：遮罩、宋体标题、关闭按钮、可滚动正文与底部操作区。Escape 与点遮罩关闭，焦点留在弹窗内。 */
export function Dialog({
  open, onClose, title, description, size = 'md', children, footer, footerAlign = 'end', headerExtra,
  dismissOnScrim = true, layer = 'base', returnFocusRef, className = '', bodyClassName = '', padded = true, closeLabel = '关闭', closeDisabled = false, ariaLabel,
}: DialogProps): React.JSX.Element {
  const titleId = useId();
  const descId = useId();
  const ref = useDialog(open, onClose, returnFocusRef);
  return (
    <AnimatePresence>
      {open && (
        <div className={`ui-dialog-layer${layer === 'top' ? ' ui-dialog-layer--top' : ''}`}>
          <motion.div
            className="ui-dialog-scrim modal-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={dismissOnScrim ? onClose : undefined}
          />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            aria-labelledby={ariaLabel ? undefined : titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className={`ui-dialog ui-dialog--${size} ${className}`}
          >
            <header className="ui-dialog-header">
              <div className="min-w-0">
                <h2 id={titleId} className="ui-dialog-title">{title}</h2>
                {description && <p id={descId} className="ui-dialog-desc">{description}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {headerExtra}
                <IconButton label={closeLabel} onClick={onClose} disabled={closeDisabled}><X /></IconButton>
              </div>
            </header>
            {padded ? <div className={`ui-dialog-body ${bodyClassName}`}>{children}</div> : children}
            {footer && <footer className={`ui-dialog-footer${footerAlign === 'between' ? ' ui-dialog-footer--between' : ''}`}>{footer}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

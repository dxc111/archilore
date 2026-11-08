// ============================================================================
// Archilore — 排版浮窗 (TypographyPopover.tsx)
// 字体、字号、行高、首行缩进、纸张、版心宽度与打字机居中
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Type,
  Focus,
  Crosshair,
  Check,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  useUIStore,
  type LiteraryFontFamily,
  type EditorMaxWidth,
} from '../../stores/ui.store';
import { Tooltip } from '../common/Tooltip';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';
import { AppearancePicker } from '../common/AppearancePicker';
import { Button, IconButton, Segmented } from '../ui';

const sectionLabel = 'mb-2 block text-[12px] font-medium text-[var(--label-secondary)]';
const rowLabel = 'text-[12px] font-medium text-[var(--label-secondary)]';
const tile = (selected: boolean): string => `ui-choice rounded-md${selected ? ' is-selected' : ''}`;

interface TypographyPopoverProps {
  className?: string;
}

export const TypographyPopover: React.FC<TypographyPopoverProps> = ({ className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useDialog(isOpen, () => setIsOpen(false), triggerRef);
  const panelStyle = useAnchoredPopup(isOpen, containerRef, panelRef, { width: 320 });

  const {
    fontFamily,
    fontSize,
    lineHeight,
    firstLineIndent,
    typewriterMode,
    focusMode,
    isZenMode,
    editorMaxWidth,
    setFontFamily,
    setFontSize,
    setLineHeight,
    toggleFirstLineIndent,
    toggleTypewriterMode,
    toggleFocusMode,
    toggleZenMode,
    setEditorMaxWidth,
  } = useUIStore();

  // 点击外部关闭
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const FONTS: Array<{ id: LiteraryFontFamily; label: string; sample: string }> = [
    { id: 'serif', label: '宋体', sample: '思源宋体' },
    { id: 'sans', label: '黑体', sample: '苹方' },
    { id: 'kaiti', label: '楷体', sample: '霞鹜文楷' },
    { id: 'fangsong', label: '仿宋', sample: '聚珍仿宋' },
  ];

  const LINE_HEIGHTS: Array<{ value: number; label: string }> = [
    { value: 1.65, label: '紧凑' },
    { value: 1.95, label: '舒适' },
    { value: 2.25, label: '宽松' },
  ];


  const MAX_WIDTHS: Array<{ id: EditorMaxWidth; label: string; desc: string }> = [
    { id: 'compact', label: '窄', desc: '一行约 65 字' },
    { id: 'standard', label: '标准', desc: '一行约 72 字' },
    { id: 'wide', label: '宽', desc: '一行约 80 字' },
    { id: 'full', label: '停在 80 字', desc: '宽屏不再拉长' },
  ];

  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      {/* 触发按钮 */}
      <Tooltip content="字体、字号、行高和纸张" side="bottom">
        <button
          ref={triggerRef}
          aria-label="排版"
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`btn-ghost h-7 px-2.5 text-[13px] flex items-center gap-1.5 select-none cursor-pointer ${
            isOpen ? 'is-open' : ''
          }`}
          aria-expanded={isOpen}
          aria-haspopup="true"
        >
          <Type className="w-3.5 h-3.5 shrink-0" />
          <span className="toolbar-slot is-type-label">排版</span>
          <span className="toolbar-slot is-meta text-[11px] text-[var(--label-tertiary)] tabular-nums">
            {fontSize}px · {FONTS.find((f) => f.id === fontFamily)?.label || '宋体'}
          </span>
          <ChevronDown
            className={`w-3 h-3 text-[var(--label-tertiary)] transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </Tooltip>

      {/* 排版浮窗挂到页面根上，模糊才能采到正文，而不是停在工具栏容器里 */}
      {isOpen &&
        createPortal(
            <div
              ref={panelRef}
              role="dialog"
              aria-label="排版"
              tabIndex={-1}
              style={{
                ...panelStyle,
                visibility: typeof panelStyle.top === 'number' ? 'visible' : 'hidden',
              }}
              className="ui-popover popover-panel max-h-[calc(100vh-32px)] overflow-y-auto space-y-5 text-[13px] select-none"
            >
            {/* 标题 */}
            <div className="flex items-center justify-between">
              <span className="ui-popover-title">排版</span>
              <IconButton label="关闭排版" size="sm" onClick={() => setIsOpen(false)} className="-mr-1.5">
                <X />
              </IconButton>
            </div>

            {/* 1. 字体选择 */}
            <div>
              <span className={sectionLabel}>正文字体</span>
              <div className="grid grid-cols-2 gap-1.5">
                {FONTS.map((f) => {
                  const isActive = fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setFontFamily(f.id)}
                      className={`${tile(isActive)} flex-col gap-0.5 px-2.5 py-2`}
                    >
                      <span className="flex w-full items-center justify-between">
                        <span className={`text-[12.5px] font-semibold ${isActive ? 'text-accent-ink' : ''}`}>{f.label}</span>
                        {isActive && <Check className="h-3 w-3 text-accent-ink" />}
                      </span>
                      <span className="mt-0.5 truncate text-[11px] text-[var(--label-tertiary)]">{f.sample}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. 字号与行间距 */}
            <div className="space-y-3">
              {/* 字号调节 */}
              <div className="flex items-center justify-between">
                <span className={rowLabel}>字号</span>
                <div className="flex items-center gap-1 rounded-md bg-[var(--fill-tertiary)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setFontSize(fontSize - 1)}
                    className="flex h-6 w-7 cursor-pointer items-center justify-center rounded-sm text-[12px] font-semibold text-[var(--label-secondary)] transition-colors hover:bg-[var(--content)] hover:text-[var(--label)]"
                    title="缩小字号"
                  >
                    A-
                  </button>
                  <span className="w-7 text-center text-[12px] font-semibold tabular-nums text-[var(--label)]">
                    {fontSize}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFontSize(fontSize + 1)}
                    className="flex h-6 w-7 cursor-pointer items-center justify-center rounded-sm text-[12px] font-semibold text-[var(--label-secondary)] transition-colors hover:bg-[var(--content)] hover:text-[var(--label)]"
                    title="放大字号"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* 行高档位 */}
              <div className="flex items-center justify-between">
                <span className={rowLabel}>行高</span>
                <Segmented
                  label="行高"
                  options={LINE_HEIGHTS.map((lh) => ({ value: String(lh.value), label: lh.label }))}
                  value={String(LINE_HEIGHTS.find((lh) => Math.abs(lineHeight - lh.value) < 0.05)?.value ?? '')}
                  onChange={(value) => setLineHeight(Number(value))}
                />
              </div>

              {/* 首行缩进 2 字符开关 */}
              <div className="flex items-center justify-between">
                <span className={rowLabel}>首行缩进两字</span>
                <button
                  type="button"
                  aria-label="首行缩进两个字符"
                  aria-pressed={firstLineIndent}
                  onClick={toggleFirstLineIndent}
                  className={`flex h-5 w-9 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-150 ${
                    firstLineIndent ? 'bg-accent' : 'bg-[var(--fill-secondary)]'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow-raised transition-transform duration-150 ${
                      firstLineIndent ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <AppearancePicker />

            {/* 4. 版心宽度与写作辅助 */}
            <div>
              <span className={sectionLabel}>版心宽度</span>
              <div className="grid grid-cols-2 gap-1.5">
                {MAX_WIDTHS.map((w) => {
                  const isSelected = editorMaxWidth === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setEditorMaxWidth(w.id)}
                      className={`${tile(isSelected)} px-2.5 py-1.5 text-[12px] ${isSelected ? 'font-semibold text-accent-ink' : 'text-[var(--label-secondary)]'}`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>

              {/* 打字机居中与单段聚焦 */}
              <div className="mt-3 flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  block
                  active={typewriterMode}
                  aria-pressed={typewriterMode}
                  onClick={toggleTypewriterMode}
                  className="flex-1 bg-[var(--fill-quaternary)]"
                  title="打字机模式保持当前光标所在行垂直居中"
                >
                  <Crosshair />
                  <span>打字机居中</span>
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  block
                  active={focusMode}
                  aria-pressed={focusMode}
                  onClick={toggleFocusMode}
                  className="flex-1 bg-[var(--fill-quaternary)]"
                  title="淡化其他段落。段落很长时，只保留光标附近几行"
                >
                  <Focus />
                  <span>单段聚焦</span>
                </Button>
              </div>
            </div>
            </div>,
          document.body,
        )}
    </div>
  );
};

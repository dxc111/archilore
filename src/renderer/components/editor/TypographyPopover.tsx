// ============================================================================
// Archilore — 排版与阅读视效弹窗组件 (TypographyPopover.tsx)
// 适配任意屏幕尺寸，集成字体、字号、行距、首行缩进、护眼纸张与打字机视效
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Type,
  AlignJustify,
  Scroll,
  Sun,
  Moon,
  Sparkles,
  Focus,
  Crosshair,
  Maximize2,
  Check,
  ChevronDown,
  X,
  Indent,
} from 'lucide-react';
import {
  useUIStore,
  type LiteraryFontFamily,
  type PaperTheme,
  type EditorMaxWidth,
} from '../../stores/ui.store';
import { Tooltip } from '../common/Tooltip';

interface TypographyPopoverProps {
  className?: string;
}

export const TypographyPopover: React.FC<TypographyPopoverProps> = ({ className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const {
    fontFamily,
    fontSize,
    lineHeight,
    firstLineIndent,
    paperTheme,
    typewriterMode,
    focusMode,
    isZenMode,
    editorMaxWidth,
    setFontFamily,
    setFontSize,
    setLineHeight,
    toggleFirstLineIndent,
    setPaperTheme,
    toggleTypewriterMode,
    toggleFocusMode,
    toggleZenMode,
    setEditorMaxWidth,
  } = useUIStore();

  // 点击外部关闭
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const FONTS: Array<{ id: LiteraryFontFamily; label: string; sample: string }> = [
    { id: 'serif', label: '宋体', sample: '思源宋体 · 文雅' },
    { id: 'sans', label: '黑体', sample: '苹方黑体 · 现代' },
    { id: 'kaiti', label: '楷体', sample: '霞鹜文楷 · 古典' },
    { id: 'fangsong', label: '仿宋', sample: '聚珍仿宋 · 清丽' },
  ];

  const LINE_HEIGHTS: Array<{ value: number; label: string }> = [
    { value: 1.65, label: '紧凑' },
    { value: 1.95, label: '舒适' },
    { value: 2.25, label: '宽松' },
  ];

  const THEMES: Array<{
    id: PaperTheme;
    name: string;
    bgHex: string;
    textHex: string;
    borderHex: string;
  }> = [
    { id: 'default', name: '纯净白', bgHex: '#ffffff', textHex: '#18181b', borderHex: '#e4e4e7' },
    { id: 'paper', name: '羊皮纸', bgHex: '#fbf8f1', textHex: '#2b2823', borderHex: '#e5ded0' },
    { id: 'eyecare', name: '豆沙绿', bgHex: '#eef5ee', textHex: '#203322', borderHex: '#d1ded1' },
    { id: 'night', name: '墨砚黑', bgHex: '#121316', textHex: '#e2e4e9', borderHex: '#2e3038' },
  ];

  const MAX_WIDTHS: Array<{ id: EditorMaxWidth; label: string; desc: string }> = [
    { id: 'compact', label: '窄版 (740px)', desc: '视线聚焦' },
    { id: 'standard', label: '标准 (880px)', desc: '黄金阅读' },
    { id: 'wide', label: '宽版 (1100px)', desc: '充裕视野' },
    { id: 'full', label: '全宽 (100%)', desc: '自适应铺满' },
  ];

  return (
    <div className={`relative inline-block ${className}`} ref={containerRef}>
      {/* 触发按钮 */}
      <Tooltip content="调节排版字体、字号、纸张与视效" side="bottom">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`h-7 px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition select-none cursor-pointer border ${
            isOpen
              ? 'bg-[#5671CB]/10 text-[#5671CB] dark:text-[#9cb1f7] border-[#5671CB]/30 dark:border-[#5671CB]/40 shadow-xs'
              : 'text-zinc-700 dark:text-zinc-300 bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/70 dark:hover:bg-zinc-700/70 border-zinc-200/80 dark:border-zinc-700/80'
          }`}
          aria-expanded={isOpen}
          aria-haspopup="true"
        >
          <Type className="w-3.5 h-3.5 text-[#5671CB] dark:text-[#9cb1f7] shrink-0" />
          <span className="font-medium tracking-tight">排版</span>
          <span className="text-[11px] text-zinc-400 font-mono hidden sm:inline">
            {fontSize}px · {FONTS.find((f) => f.id === fontFamily)?.label || '宋体'}
          </span>
          <ChevronDown
            className={`w-3 h-3 text-zinc-400 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#5671CB]' : ''
            }`}
          />
        </button>
      </Tooltip>

      {/* 排版浮窗卡片 */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-80 max-w-[90vw] p-4 bg-white/95 dark:bg-[#16171a]/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-zinc-200/90 dark:border-zinc-800/90 z-50 text-xs text-zinc-700 dark:text-zinc-300 divide-y divide-zinc-100 dark:divide-zinc-800/70 space-y-3.5 select-none"
          >
            {/* 顶栏标题 */}
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
                <Type className="w-4 h-4 text-[#5671CB]" />
                <span>排版与阅读视效</span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 1. 字体选择 */}
            <div className="pt-3">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2 block">
                正文字体族
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {FONTS.map((f) => {
                  const isActive = fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFontFamily(f.id)}
                      className={`p-2 rounded-xl text-left border transition flex flex-col cursor-pointer ${
                        isActive
                          ? 'bg-[#5671CB]/10 border-[#5671CB]/40 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
                          : 'bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200/60 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-xs">{f.label}</span>
                        {isActive && <Check className="w-3 h-3 text-[#5671CB] dark:text-[#9cb1f7]" />}
                      </div>
                      <span className="text-[10px] text-zinc-400 mt-0.5 truncate">{f.sample}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. 字号与行间距 */}
            <div className="pt-3 space-y-3">
              {/* 字号调节 */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  字号大小
                </span>
                <div className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
                  <button
                    type="button"
                    onClick={() => setFontSize(fontSize - 1)}
                    className="w-6 h-6 flex items-center justify-center rounded-md font-bold text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
                    title="缩小字号"
                  >
                    A-
                  </button>
                  <span className="font-mono font-semibold text-xs w-7 text-center text-zinc-900 dark:text-zinc-100">
                    {fontSize}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFontSize(fontSize + 1)}
                    className="w-6 h-6 flex items-center justify-center rounded-md font-bold text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
                    title="放大字号"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* 行高档位 */}
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  行高比例
                </span>
                <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 p-0.5 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
                  {LINE_HEIGHTS.map((lh) => {
                    const isSelected = Math.abs(lineHeight - lh.value) < 0.05;
                    return (
                      <button
                        key={lh.value}
                        type="button"
                        onClick={() => setLineHeight(lh.value)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                          isSelected
                            ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
                            : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        {lh.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 首行缩进 2 字符开关 */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Indent className="w-3.5 h-3.5 text-zinc-400" />
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    段落首行缩进 (2字符)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleFirstLineIndent}
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors duration-200 flex items-center cursor-pointer ${
                    firstLineIndent ? 'bg-[#5671CB]' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                      firstLineIndent ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* 3. 纸张与背景底色 */}
            <div className="pt-3">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2 block">
                阅读护眼底色
              </label>
              <div className="grid grid-cols-4 gap-2">
                {THEMES.map((t) => {
                  const isSelected = paperTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPaperTheme(t.id)}
                      className={`h-11 rounded-xl flex flex-col items-center justify-center p-1 border transition relative cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[#5671CB] ring-offset-1 dark:ring-offset-[#16171a] shadow-xs'
                          : 'hover:scale-102'
                      }`}
                      style={{
                        backgroundColor: t.bgHex,
                        borderColor: isSelected ? '#5671CB' : t.borderHex,
                        color: t.textHex,
                      }}
                      title={t.name}
                    >
                      <span className="font-semibold text-[11px]">{t.name}</span>
                      {isSelected && (
                        <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#5671CB] text-white flex items-center justify-center text-[9px] shadow-xs">
                          ✓
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. 版面宽度与沉浸视效 */}
            <div className="pt-3 space-y-2">
              <label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5 block">
                版心宽度
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {MAX_WIDTHS.map((w) => {
                  const isSelected = editorMaxWidth === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setEditorMaxWidth(w.id)}
                      className={`px-2 py-1.5 rounded-lg text-left border transition text-[11px] cursor-pointer ${
                        isSelected
                          ? 'bg-[#5671CB]/10 border-[#5671CB]/40 text-[#5671CB] dark:text-[#9cb1f7] font-semibold'
                          : 'bg-zinc-50 dark:bg-zinc-900/40 border-zinc-200/60 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>

              {/* 沉浸快捷开关 */}
              <div className="pt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTypewriterMode}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                    typewriterMode
                      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                  title="打字机模式保持当前光标所在行垂直居中"
                >
                  <Crosshair className="w-3 h-3" />
                  <span>打字机居中</span>
                </button>

                <button
                  type="button"
                  onClick={toggleFocusMode}
                  className={`flex-1 py-1.5 px-2 rounded-lg border text-[11px] font-medium transition flex items-center justify-center gap-1 cursor-pointer ${
                    focusMode
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                  title="段落聚焦模式淡化非当前编辑段落"
                >
                  <Focus className="w-3 h-3" />
                  <span>单段聚焦</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

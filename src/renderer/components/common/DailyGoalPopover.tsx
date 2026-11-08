// ============================================================================
// Archilore — 每日写作目标设定浮窗 (DailyGoalPopover)
// 优雅微交互、预设快捷选取、即时自适应计算与持久化存储
// ============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, X } from 'lucide-react';
import { useEditorStore } from '../../stores/editor.store';
import { toast } from 'sonner';
import { Button, IconButton } from '../ui';

interface DailyGoalPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESETS = [
  { label: '1,000 字', value: 1000, desc: '少量' },
  { label: '2,000 字', value: 2000, desc: '日常' },
  { label: '4,000 字', value: 4000, desc: '连载' },
  { label: '8,000 字', value: 8000, desc: '加更' },
  { label: '12,000 字', value: 12000, desc: '赶稿' },
];

export const DailyGoalPopover: React.FC<DailyGoalPopoverProps> = ({ isOpen, onClose }) => {
  const { todayWordCount, dailyTarget, setDailyTarget } = useEditorStore();
  const [customValue, setCustomValue] = useState<string>(String(dailyTarget));
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCustomValue(String(dailyTarget));
  }, [dailyTarget]);

  // 点击外部自动关闭 & ESC 关闭
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const progressPercent = Math.min(100, Math.round((todayWordCount / (dailyTarget || 1)) * 100));
  const wordsRemaining = Math.max(0, dailyTarget - todayWordCount);
  const isCompleted = todayWordCount >= dailyTarget;

  const handleSelectPreset = (value: number) => {
    setDailyTarget(value);
    setCustomValue(String(value));
    toast.success(`今日目标 ${value.toLocaleString()} 字`);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(customValue, 10);
    if (!isNaN(val) && val > 0) {
      setDailyTarget(val);
      toast.success(`今日目标 ${val.toLocaleString()} 字`);
      onClose();
    } else {
      toast.error('请输入大于 0 的字数');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-transparent" onClick={onClose} />
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="ui-popover absolute bottom-9 left-1/2 -translate-x-1/2 z-50 w-80 !p-5 select-none"
          >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="font-display text-[16px] font-semibold tracking-[0.02em]">今日写作目标</h4>
              <p className="mt-1 text-[12px] text-[var(--label-tertiary)]">每天写一点，比偶尔写很多更稳。</p>
            </div>
            <IconButton size="sm" label="关闭" onClick={onClose}><X /></IconButton>
          </div>

          <div className="mt-5">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-[26px] font-semibold tabular-nums leading-none">{todayWordCount.toLocaleString()}</span>
              <span className="text-[12px] tabular-nums text-[var(--label-tertiary)]">/ {(dailyTarget || 4000).toLocaleString()} 字 · {progressPercent}%</span>
            </div>
            <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[var(--fill-secondary)]">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${isCompleted ? 'bg-[var(--success)]' : 'bg-accent'}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-2 text-[12px] text-[var(--label-tertiary)]">
              {isCompleted ? <span className="inline-flex items-center gap-1 text-[var(--success-ink)]"><Check className="h-3 w-3" />今天的目标已经完成</span> : `还差 ${wordsRemaining.toLocaleString()} 字`}
            </p>
          </div>

          <div className="mt-5">
            <p className="ui-eyebrow mb-2">常用目标</p>
            <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="常用目标">
              {PRESETS.map((p) => {
                const isSelected = dailyTarget === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    title={p.desc}
                    onClick={() => handleSelectPreset(p.value)}
                    className={`ui-choice !items-center !justify-center !gap-0 !p-0 h-12 flex-col text-center ${isSelected ? 'is-selected' : ''}`}
                  >
                    <strong className="!text-[12px] tabular-nums">{p.label.replace(' 字', '')}</strong>
                    <small className="!mt-0.5 !text-[11px]">{p.desc}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleCustomSubmit} className="mt-5 flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="number"
                min="100"
                step="100"
                value={customValue}
                onChange={(e) => setCustomValue(e.target.value)}
                placeholder="自定义字数"
                aria-label="自定义每日字数"
                className="ui-input ui-input--sm pr-8 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-[var(--label-tertiary)]">字</span>
            </div>
            <Button type="submit" size="sm" variant="primary">设定</Button>
          </form>
        </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

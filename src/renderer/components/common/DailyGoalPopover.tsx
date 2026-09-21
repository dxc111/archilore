// ============================================================================
// Archilore — 每日写作目标设定浮窗 (DailyGoalPopover)
// 优雅微交互、预设快捷选取、即时自适应计算与持久化存储
// ============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Target, Check, Sparkles, X, Flame, TrendingUp } from 'lucide-react';
import { useEditorStore } from '../../stores/editor.store';
import { toast } from 'sonner';

interface DailyGoalPopoverProps {
  isOpen: boolean;
  onClose: () => void;
}

const PRESETS = [
  { label: '1,000 字', value: 1000, desc: '灵感微更' },
  { label: '2,000 字', value: 2000, desc: '稳健日常' },
  { label: '4,000 字', value: 4000, desc: '标准连载' },
  { label: '8,000 字', value: 8000, desc: '爆更冲刺' },
  { label: '12,000 字', value: 12000, desc: '闭关狂飙' },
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
    toast.success(`已设定今日写作目标为 ${value.toLocaleString()} 字`);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(customValue, 10);
    if (!isNaN(val) && val > 0) {
      setDailyTarget(val);
      toast.success(`今日目标已更新为 ${val.toLocaleString()} 字`);
      onClose();
    } else {
      toast.error('请输入有效的目标字数（大于 0）');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-transparent" onClick={onClose} />
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="absolute bottom-9 left-1/2 -translate-x-1/2 z-50 w-80 bg-white dark:bg-[#141517] rounded-2xl shadow-2xl border border-zinc-200 dark:border-[#3F3F3F] p-4 select-none text-zinc-800 dark:text-[#BBBEC8]"
          >
          {/* 顶栏标题与关闭按钮 */}
          <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-[#3F3F3F]/60">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-[#5671CB]/10 dark:bg-[#5671CB]/20 text-[#5671CB] dark:text-[#9cb1f7]">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs text-zinc-900 dark:text-zinc-100">设定今日写作目标</h4>
                <p className="text-[10px] text-zinc-400 dark:text-[#BBBEC8]/60 font-mono">保持稳定的创作节奏与心流</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-[#1c1d21] transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 进度仪表卡片 */}
          <div className="my-3 p-3 bg-zinc-50 dark:bg-[#0A0B0B] rounded-xl border border-zinc-200/80 dark:border-[#3F3F3F]/60">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[11px] text-zinc-500 dark:text-[#BBBEC8] flex items-center gap-1 font-mono">
                <TrendingUp className="w-3 h-3 text-[#5671CB]" />
                今日达成度
              </span>
              <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">
                {progressPercent}%
              </span>
            </div>

            {/* 进度条 */}
            <div className="w-full h-2 bg-zinc-200 dark:bg-[#3F3F3F] rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full transition-all duration-300 ${
                  isCompleted ? 'bg-emerald-500' : 'bg-[#5671CB] shadow-[0_0_8px_rgba(86,113,203,0.5)]'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="flex justify-between items-center mt-2 text-[10px] text-zinc-500 dark:text-[#BBBEC8]/70 font-mono">
              <span>已写 {todayWordCount.toLocaleString()} 字</span>
              {isCompleted ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                  <Check className="w-3 h-3" />
                  已超额完成！
                </span>
              ) : (
                <span>还差 {wordsRemaining.toLocaleString()} 字</span>
              )}
            </div>
          </div>

          {/* 快捷档位预设 */}
          <div className="space-y-1.5 mb-3">
            <label className="text-[10px] font-semibold text-zinc-400 dark:text-[#BBBEC8]/60 uppercase tracking-wider block font-mono">
              快速预设
            </label>
            <div className="grid grid-cols-5 gap-1">
              {PRESETS.map((p) => {
                const isSelected = dailyTarget === p.value;
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => handleSelectPreset(p.value)}
                    className={`py-1.5 px-1 rounded-lg text-center transition flex flex-col items-center justify-center border ${
                      isSelected
                        ? 'bg-[#5671CB] text-white border-[#5671CB] font-bold shadow-[0_0_10px_rgba(86,113,203,0.35)]'
                        : 'border-zinc-200 dark:border-[#3F3F3F] hover:bg-zinc-100 dark:hover:bg-[#1c1d21] text-zinc-600 dark:text-[#BBBEC8]'
                    }`}
                  >
                    <span className="text-[10px] font-mono leading-none">{p.label.replace(' 字', '')}</span>
                    <span className="text-[8px] text-zinc-400 dark:text-[#BBBEC8]/60 mt-0.5 scale-90">
                      {p.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 自定义输入框 */}
          <form onSubmit={handleCustomSubmit} className="pt-2 border-t border-zinc-100 dark:border-[#3F3F3F]/60 space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type="number"
                  min="100"
                  step="100"
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  placeholder="自定义字数..."
                  className="w-full pl-2.5 pr-7 py-1.5 text-xs bg-zinc-50 dark:bg-[#0A0B0B] border border-zinc-200 dark:border-[#3F3F3F] rounded-lg outline-none focus:ring-1 focus:ring-[#5671CB] focus:border-[#5671CB] font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none text-zinc-800 dark:text-zinc-100"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400 dark:text-[#BBBEC8]/60 pointer-events-none select-none font-mono">
                  字
                </span>
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 btn-primary rounded-lg text-xs font-semibold shadow-xs transition shrink-0 cursor-pointer"
              >
                设定
              </button>
            </div>
          </form>
        </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

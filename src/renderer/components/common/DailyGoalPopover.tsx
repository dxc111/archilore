// ============================================================================
// ArchiLore — 每日写作目标设定浮窗 (DailyGoalPopover)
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
        <motion.div
          ref={popoverRef}
          initial={{ opacity: 0, y: 8, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.96 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className="absolute bottom-8 left-36 z-50 w-80 bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 p-4 select-none text-gray-800 dark:text-gray-100"
        >
          {/* 顶栏标题与关闭按钮 */}
          <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-xs">设定今日写作目标</h4>
                <p className="text-[10px] text-gray-400">保持稳定的创作节奏与心流</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 进度仪表卡片 */}
          <div className="my-3 p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-100 dark:border-gray-800">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-sky-500" />
                今日达成度
              </span>
              <span className="font-mono text-xs font-bold text-sky-600 dark:text-sky-400">
                {progressPercent}%
              </span>
            </div>

            {/* 进度条 */}
            <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full transition-all duration-300 ${
                  isCompleted ? 'bg-emerald-500' : 'bg-gradient-to-r from-sky-500 to-indigo-500'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="flex justify-between items-center mt-2 text-[10px] text-gray-500 dark:text-gray-400 font-mono">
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
            <label className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">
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
                        ? 'bg-sky-50 dark:bg-sky-950/80 border-sky-500 text-sky-600 dark:text-sky-300 font-bold shadow-xs'
                        : 'border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    <span className="text-[10px] font-mono leading-none">{p.label.replace(' 字', '')}</span>
                    <span className="text-[8px] text-gray-400 dark:text-gray-500 mt-0.5 scale-90">
                      {p.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 自定义输入框 */}
          <form onSubmit={handleCustomSubmit} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <input
                  type="number"
                  min="100"
                  step="100"
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  placeholder="自定义字数..."
                  className="w-full pl-2.5 pr-7 py-1.5 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-sky-500 font-mono [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-gray-400 pointer-events-none select-none">
                  字
                </span>
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-xs transition shrink-0"
              >
                设定
              </button>
            </div>
          </form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

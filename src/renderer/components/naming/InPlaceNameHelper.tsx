// ============================================================================
// Archilore — 行内灵感起名微组件 (InPlaceNameHelper)
// 适用于 CharacterModal 与 LocationModal，就近唤出当前宇宙下的灵感候选
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, RotateCw, Check, X, Tag } from 'lucide-react';
import { useNamingStore } from '../../stores/naming.store.js';
import type { NamingCategory, NamingCandidate } from '@shared/types/index.js';

interface InPlaceNameHelperProps {
  category: NamingCategory;
  hint?: string;
  gender?: 'male' | 'female' | 'neutral' | 'all';
  surname?: string;
  tier?: string;
  element?: string;
  onSelect: (name: string, candidate: NamingCandidate) => void;
  className?: string;
}

export const InPlaceNameHelper: React.FC<InPlaceNameHelperProps> = ({
  category,
  hint,
  gender,
  surname,
  tier,
  element,
  onSelect,
  className = '',
}) => {
  const { quickGenerateInPlace } = useNamingStore();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [candidates, setCandidates] = useState<NamingCandidate[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  // 点击外部自动关闭
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const handleFetchCandidates = async () => {
    setIsLoading(true);
    try {
      const res = await quickGenerateInPlace({
        category,
        count: 5,
        hint,
        gender,
        surname,
        tier,
        element,
      });
      setCandidates(res);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isOpen) {
      setIsOpen(true);
      if (candidates.length === 0) {
        handleFetchCandidates();
      }
    } else {
      setIsOpen(false);
    }
  };

  return (
    <div className={`relative inline-flex items-center ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        className="px-2 py-0.5 text-[11px] font-medium text-[#5671CB] bg-[#5671CB]/8 hover:bg-[#5671CB]/15 rounded-md flex items-center gap-1 transition cursor-pointer select-none border border-[#5671CB]/15"
        title="根据当前宇宙文风与设定，智能推演一组契合的名字"
      >
        <Sparkles className="w-3 h-3 text-[#5671CB]" />
        <span>灵感起名</span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 top-full mt-1.5 w-72 max-w-[90vw] bg-white dark:bg-[#1E1E22] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl z-50 p-2.5 space-y-2 select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <span className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#5671CB]" />
                宇宙灵感推荐
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleFetchCandidates}
                  disabled={isLoading}
                  className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
                  title="换一批"
                >
                  <RotateCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-[#5671CB]' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            {isLoading && candidates.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-400 flex flex-col items-center gap-2">
                <RotateCw className="w-4 h-4 animate-spin text-[#5671CB]" />
                <span>正在推演防撞车灵感名...</span>
              </div>
            ) : candidates.length === 0 ? (
              <div className="py-4 text-center text-xs text-zinc-400">
                暂无合适候选，请点击刷新重试
              </div>
            ) : (
              <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
                {candidates.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => {
                      onSelect(c.name, c);
                      setIsOpen(false);
                    }}
                    className="p-2 rounded-lg hover:bg-[#5671CB]/8 dark:hover:bg-[#5671CB]/15 transition cursor-pointer group border border-transparent hover:border-[#5671CB]/20 flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 group-hover:text-[#5671CB] transition-colors">
                        {c.name}
                      </span>
                      {c.tag && (
                        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.2 rounded font-normal">
                          {c.tag}
                        </span>
                      )}
                    </div>
                    {c.meaning && (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {c.meaning}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-[10px] text-zinc-400">
              <span>点击直接填入并关闭</span>
              <button
                type="button"
                onClick={handleFetchCandidates}
                disabled={isLoading}
                className="text-[#5671CB] hover:underline flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
              >
                <span>换一批</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

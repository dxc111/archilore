// ============================================================================
// Archilore — 名字旁的起名浮窗 (InPlaceNameHelper)
// 适用于 CharacterModal 与 LocationModal，就近给出符合这本书文风的名字
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { RotateCw, X } from 'lucide-react';
import { useNamingStore } from '../../stores/naming.store.js';
import type { NamingCategory, NamingCandidate } from '@shared/types/index.js';
import { Button, IconButton, Tag } from '../ui';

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
      <Button
        variant="tinted"
        size="sm"
        onClick={handleToggle}
        className="select-none"
        title="根据这本书的文风和设定，起几个名字"
      >
        <span>帮我起名</span>
      </Button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="ui-popover absolute left-0 top-full z-50 mt-1.5 w-72 max-w-[90vw] space-y-2 p-3 select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="ui-popover-title">起名建议</span>
              <div className="flex items-center gap-0.5">
                <IconButton label="换一批" size="sm" onClick={handleFetchCandidates} disabled={isLoading}>
                  <RotateCw className={isLoading ? 'animate-spin text-accent-ink' : ''} />
                </IconButton>
                <IconButton label="收起起名建议" size="sm" onClick={() => setIsOpen(false)}>
                  <X />
                </IconButton>
              </div>
            </div>

            {isLoading && candidates.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center text-[12px] text-[var(--label-tertiary)]">
                <RotateCw className="h-4 w-4 animate-spin text-accent-ink" />
                <span>正在起名…</span>
              </div>
            ) : candidates.length === 0 ? (
              <div className="py-4 text-center text-[12px] text-[var(--label-tertiary)]">
                没有合适的名字，点「换一批」再试。
              </div>
            ) : (
              <div className="max-h-56 space-y-0.5 overflow-y-auto">
                {candidates.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => {
                      onSelect(c.name, c);
                      setIsOpen(false);
                    }}
                    className="group flex w-full flex-col gap-0.5 rounded-md p-2 text-left transition hover:bg-[var(--fill-tertiary)]"
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[var(--label)] transition-colors group-hover:text-accent-ink">
                        {c.name}
                      </span>
                      {c.tag && <Tag>{c.tag}</Tag>}
                    </span>
                    {c.meaning && (
                      <span className="line-clamp-2 text-[12px] leading-relaxed text-[var(--label-secondary)]">
                        {c.meaning}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--label-tertiary)]">
              <span>点名字即可填入</span>
              <Button variant="link" size="sm" onClick={handleFetchCandidates} disabled={isLoading} className="text-[11px]">
                换一批
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

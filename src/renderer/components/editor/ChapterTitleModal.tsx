// ============================================================================
// Archilore — 章节名 (ChapterTitleModal.tsx)
// 根据本章正文给出几个备选章节名，作者选用后可再改
// ============================================================================

import React, { useState, useEffect } from 'react';
import {
  Heading2,
  Check,
  RotateCw,
  ArrowRight,
} from 'lucide-react';
import { useOutlineStore } from '../../stores/outline.store';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Dialog, Tag } from '../ui';
import type { ChapterTitleCandidate } from '@shared/types/index.js';

interface ChapterTitleModalProps {
  isOpen: boolean;
  onClose: () => void;
  nodeId: string;
  currentTitle: string;
  chapterText?: string;
  volumeTitle?: string;
  onApplyTitle?: (title: string) => void;
}

export const ChapterTitleModal: React.FC<ChapterTitleModalProps> = ({
  isOpen,
  onClose,
  nodeId,
  currentTitle,
  chapterText = '',
  volumeTitle,
  onApplyTitle,
}) => {
  const { updateNode } = useOutlineStore();
  const { currentProject } = useProjectStore();
  const { activeProvider, activeModelId } = useAgentStore();

  const [titleInput, setTitleInput] = useState(currentTitle);
  const [isGenerating, setIsGenerating] = useState(false);
  const [candidates, setCandidates] = useState<ChapterTitleCandidate[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setTitleInput(currentTitle);
  }, [currentTitle, isOpen]);

  // 打开时若暂无候选且正文非空，自动生成一次
  useEffect(() => {
    if (isOpen && candidates.length === 0) {
      handleGenerate();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const res = await window.api.agent.generateChapterTitles({
        chapterText,
        currentTitle,
        volumeTitle,
        bookName: currentProject?.name,
        provider: activeProvider,
        modelId: activeModelId,
      });

      if (res.candidates && res.candidates.length > 0) {
        setCandidates(res.candidates);
      }
    } catch (err) {
      showError('生成章节名', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyCandidate = (c: ChapterTitleCandidate) => {
    setTitleInput(c.title);
    setSelectedId(c.id);
  };

  const handleConfirm = async () => {
    if (!titleInput.trim()) {
      showToast('请先填写章节名', 'warning');
      return;
    }

    try {
      await updateNode(nodeId, {
        title: titleInput.trim(),
        projectId: currentProject?.id,
      });
      if (onApplyTitle) {
        onApplyTitle(titleInput.trim());
      }
      showToast(`已改为「${titleInput.trim()}」`, 'success');
      onClose();
    } catch (err) {
      showError('保存章节名', err);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size="md"
      className="select-none overscroll-contain"
      title="章节名"
      description="根据本章正文给出几个备选，选一个再改。"
      bodyClassName="space-y-6"
      footerAlign="between"
      footer={<>
        <span className="text-[11px] text-[var(--label-tertiary)]">
          Enter 保存，Esc 取消
        </span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={handleConfirm}>
            <Check />
            <span>保存章节名</span>
          </Button>
        </div>
      </>}
    >
      {/* 当前标题 */}
      <div className="ui-field">
        <label htmlFor="chapter-title-input" className="ui-label">
          章节名
        </label>
        <div className="relative">
          <Heading2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--label-tertiary)]" />
          <input
            id="chapter-title-input"
            name="chapter-title"
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleConfirm();
              if (e.key === 'Escape') onClose();
            }}
            placeholder="如：第一章 雨夜来信"
            className="ui-input pl-9 font-medium"
            autoFocus
            data-autofocus
          />
        </div>
      </div>

      {/* 候选章节名 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[var(--label-secondary)]">
            备选
          </span>
          <Button variant="link" size="sm" onClick={handleGenerate} disabled={isGenerating}>
            <RotateCw className={isGenerating ? 'animate-spin' : ''} />
            <span>换一批</span>
          </Button>
        </div>

        {isGenerating && candidates.length === 0 ? (
          <div className="space-y-2 py-8 text-center text-[var(--label-tertiary)]">
            <RotateCw className="mx-auto h-5 w-5 animate-spin" />
            <p className="text-[12px]">正在起名…</p>
          </div>
        ) : (
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {candidates.map((c) => {
              const isSelected = selectedId === c.id || titleInput === c.title;
              return (
                <button
                  type="button"
                  key={c.id}
                  aria-pressed={isSelected}
                  onClick={() => handleApplyCandidate(c)}
                  className={`group flex w-full items-center justify-between rounded-md p-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-soft)]'
                      : 'hover:bg-[var(--fill-tertiary)]'
                  }`}
                >
                  <span className="min-w-0 pr-2">
                    <span className="flex items-center gap-2">
                      <span className={`truncate text-[13px] font-semibold transition-colors ${isSelected ? 'text-accent-ink' : 'text-[var(--label)] group-hover:text-accent-ink'}`}>
                        {c.title}
                      </span>
                      <Tag className="shrink-0">{c.style}</Tag>
                    </span>
                    {c.rationale && (
                      <span className="mt-0.5 block truncate text-[11px] text-[var(--label-tertiary)]">
                        {c.rationale}
                      </span>
                    )}
                  </span>

                  <span
                    aria-hidden="true"
                    className={`shrink-0 transition ${
                      isSelected
                        ? 'text-accent-ink'
                        : 'text-[var(--label-tertiary)] opacity-0 group-hover:text-accent-ink group-hover:opacity-100'
                    }`}
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
};

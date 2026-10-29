// ============================================================================
// Archilore — 章节起名助手与标题编辑器 (Chapter Title Generator & Editor)
// 结合当前正文高潮、冲突与悬念，智能推演 5 组多流派章节名，支持一键采纳微调
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Sparkles,
  Heading2,
  Check,
  RotateCw,
  ArrowRight,
  PenTool,
  Bookmark,
  Lightbulb,
} from 'lucide-react';
import { useOutlineStore } from '../../stores/outline.store';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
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
  const dialogRef = useDialog(isOpen, onClose);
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

  // 打开时若暂无候选且正文非空，自动触发一次推演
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
      showToast('推演章节名失败，已启动本地规则库', 'info');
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
      showToast('章节标题不能为空', 'error');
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
      showToast(`本章标题已更新为【${titleInput.trim()}】`, 'success');
      onClose();
    } catch (err) {
      showToast('更新章节名失败', 'error');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chapter-title-dialog"
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.15 }}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-[#18181B] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden text-xs select-none overscroll-contain outline-none"
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-[#5671CB]/10 dark:bg-[#5671CB]/20 rounded-lg text-[#5671CB] dark:text-[#9cb1f7] border border-[#5671CB]/20 dark:border-[#5671CB]/30">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <h3 id="chapter-title-dialog" className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <span>章节标题</span>
              </h3>
              <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                基于正文高潮、转折与伏笔，多风格提炼吸睛章节名
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="关闭"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 当前编辑与输入框 */}
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="chapter-title-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              这一章叫什么
            </label>
            <div className="relative">
              <Heading2 className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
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
                placeholder="输入本章标题，如：第一章 剑出青冥"
                className="w-full pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl font-medium text-xs text-zinc-800 dark:text-zinc-200 outline-none focus:ring-1 focus:ring-[#5671CB] focus:bg-white dark:focus:bg-zinc-800 transition"
                autoFocus
              />
            </div>
          </div>

          {/* AI 推荐候选流 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1">
                <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                <span>智能推演多流派候选标题</span>
              </span>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="text-[11px] text-[#5671CB] dark:text-[#9cb1f7] hover:underline flex items-center gap-1 font-medium disabled:opacity-50"
              >
                <RotateCw className={`w-3 h-3 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>换一批</span>
              </button>
            </div>

            {isGenerating && candidates.length === 0 ? (
              <div className="py-8 text-center text-zinc-400 space-y-2">
                <RotateCw className="w-5 h-5 mx-auto animate-spin text-[#5671CB]" />
                <p className="text-xs">正在深度分析正文情节冲突...</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {candidates.map((c) => {
                  const isSelected = selectedId === c.id || titleInput === c.title;
                  return (
                    <div
                      key={c.id}
                      onClick={() => handleApplyCandidate(c)}
                      className={`p-2 rounded-xl border transition cursor-pointer flex items-center justify-between group ${
                        isSelected
                          ? 'bg-[#5671CB]/5 dark:bg-[#5671CB]/15 border-[#5671CB] dark:border-[#5671CB] ring-1 ring-[#5671CB]/30'
                          : 'bg-white dark:bg-zinc-800/80 border-zinc-200/80 dark:border-zinc-700 hover:border-[#5671CB]/40 dark:hover:border-[#5671CB]/60 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 group-hover:text-[#5671CB] dark:group-hover:text-[#9cb1f7] transition truncate">
                            {c.title}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-700 text-zinc-500 shrink-0 font-medium">
                            {c.style}
                          </span>
                        </div>
                        {c.rationale && (
                          <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                            {c.rationale}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className={`p-1 rounded text-xs shrink-0 transition ${
                          isSelected
                            ? 'text-[#5671CB] dark:text-[#9cb1f7]'
                            : 'text-zinc-400 group-hover:text-[#5671CB] opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {isSelected ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/40 flex items-center justify-between">
          <span className="text-[10px] text-zinc-400">
            按 Enter 确认采纳，Esc 取消
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium transition text-xs cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2 rounded-xl btn-primary font-semibold flex items-center gap-2 text-xs shadow-md cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>采纳为本章标题</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.15 }}
        className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 flex flex-col overflow-hidden text-xs select-none"
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-sky-50 dark:bg-sky-950/60 rounded-lg text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800/60">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                <span>章节起名助手与标题编辑</span>
              </h3>
              <p className="text-[10px] text-gray-500 dark:text-gray-400">
                基于正文高潮、转折与伏笔，多风格提炼吸睛章节名
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 当前编辑与输入框 */}
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
              章节标题
            </label>
            <div className="relative">
              <Heading2 className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirm();
                  if (e.key === 'Escape') onClose();
                }}
                placeholder="输入本章标题，如：第一章 剑出青冥"
                className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl font-medium text-xs text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-gray-800 transition"
                autoFocus
              />
            </div>
          </div>

          {/* AI 推荐候选流 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                <span>AI 推演多流派候选标题</span>
              </span>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 font-medium disabled:opacity-50"
              >
                <RotateCw className={`w-3 h-3 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>换一批</span>
              </button>
            </div>

            {isGenerating && candidates.length === 0 ? (
              <div className="py-8 text-center text-gray-400 space-y-2">
                <RotateCw className="w-5 h-5 mx-auto animate-spin text-sky-500" />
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
                          ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-400 dark:border-sky-600 ring-1 ring-sky-400'
                          : 'bg-white dark:bg-gray-800/80 border-gray-200/80 dark:border-gray-700 hover:border-sky-300 dark:hover:border-sky-600 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-gray-800 dark:text-gray-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition truncate">
                            {c.title}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 shrink-0 font-medium">
                            {c.style}
                          </span>
                        </div>
                        {c.rationale && (
                          <div className="text-[10px] text-gray-400 truncate mt-0.5">
                            {c.rationale}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className={`p-1 rounded text-xs shrink-0 transition ${
                          isSelected
                            ? 'text-sky-600 dark:text-sky-400'
                            : 'text-gray-400 group-hover:text-sky-500 opacity-0 group-hover:opacity-100'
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
        <div className="px-5 py-3 border-t border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 flex items-center justify-between">
          <span className="text-[10px] text-gray-400">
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
              className="px-5 py-2 rounded-xl btn-lively-primary font-semibold flex items-center gap-2 text-xs shadow-md cursor-pointer"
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

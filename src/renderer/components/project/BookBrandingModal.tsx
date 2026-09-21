// ============================================================================
// Archilore — 作品档案与书名简介灵感工坊 (Book Branding & Synopsis Modal)
// 支持书名/简介自由修改、AI 多风格爆款推演、一键采纳与持久化存盘
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Sparkles,
  BookOpen,
  Check,
  RotateCw,
  Copy,
  PenTool,
  Bookmark,
  Layers,
  ArrowRight,
  Flame,
  Shield,
  Search,
  Laugh,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import type { BookBrandingCandidate } from '@shared/types/index.js';

const GENRES = [
  '玄幻高武',
  '仙侠修真',
  '科幻未来',
  '悬疑惊悚',
  '都市异能',
  '历史穿越',
  '末世求生',
  '奇幻史诗',
  '轻小说',
];

export const BookBrandingModal: React.FC = () => {
  const {
    currentProject,
    isBrandingModalOpen,
    setIsBrandingModalOpen,
    updateProject,
  } = useProjectStore();
  const { activeProvider, activeModelId } = useAgentStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('玄幻高武');
  const [customIdea, setCustomIdea] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [candidates, setCandidates] = useState<BookBrandingCandidate[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);

  useEffect(() => {
    if (currentProject) {
      setName(currentProject.name || '');
      setDescription(currentProject.description || '');
    }
  }, [currentProject, isBrandingModalOpen]);

  if (!isBrandingModalOpen || !currentProject) return null;

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const res = await window.api.agent.generateBranding({
        idea: customIdea.trim() || undefined,
        currentName: name.trim() || undefined,
        currentDescription: description.trim() || undefined,
        genre,
        axioms: currentProject.axioms?.map((a) => ({ title: a.title, content: a.content })),
        provider: activeProvider,
        modelId: activeModelId,
      });

      if (res.candidates && res.candidates.length > 0) {
        setCandidates(res.candidates);
        showToast(`已推演生成 ${res.candidates.length} 组多流派书名与文案！`, 'success');
      }
    } catch (err) {
      showToast('生成书名与文案失败，请稍后重试', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyCandidate = (c: BookBrandingCandidate) => {
    setName(c.title);
    setDescription(c.synopsis);
    setSelectedCandidateId(c.id);
    showToast(`已采纳【${c.title}】，可继续在上方输入框微调`, 'info');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('书名不能为空', 'error');
      return;
    }

    setIsSaving(true);
    try {
      await updateProject(currentProject.id, {
        name: name.trim(),
        description: description.trim(),
      });
      showToast('作品信息与简介已成功持久化！', 'success');
      setIsBrandingModalOpen(false);
    } catch (err) {
      showToast('保存失败，请重试', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        transition={{ duration: 0.15 }}
        className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 flex flex-col overflow-hidden text-xs"
      >
        {/* 顶部标题栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/40">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-purple-50 dark:bg-purple-950/60 rounded-xl text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800/60">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                <span>作品设定与书名工坊</span>
                <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                  基础信息 · 灵感推演
                </span>
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                修改作品书名与故事简介，或使用 AI 辅助构思多流派书名文案
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsBrandingModalOpen(false)}
            className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 主体滚动区：上下或左右分层 */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 表单编辑区 */}
          <form id="project-form" onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  作品书名 <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <BookOpen className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="输入吸引人的书名，如《星火纪元》"
                    className="w-full pl-9 pr-3 py-2 bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 rounded-xl font-medium text-xs text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-gray-800 transition"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  题材流派
                </label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 rounded-xl font-medium text-xs text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-sky-500 transition"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  作品简介 / 宣传文案 (Blurb & Hook)
                </label>
                <span className="text-[10px] text-gray-400 font-mono">
                  {description.length} 字
                </span>
              </div>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="为本书撰写扣人心弦的故事简介、核心危机与主角看点..."
                className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 rounded-xl font-medium text-xs text-gray-800 dark:text-gray-200 outline-none focus:ring-1 focus:ring-sky-500 focus:bg-white dark:focus:bg-gray-800 transition leading-relaxed"
              />
            </div>
          </form>

          {/* AI 灵感推演控制台 */}
          <div className="p-4 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-purple-800 dark:text-purple-300">
                <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>AI 灵感引擎：推演多风格爆款书名与黄金简介</span>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating}
                className="px-3.5 py-1.5 rounded-xl btn-lively-primary font-semibold flex items-center gap-1.5 text-xs shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                    <span>正在推演创意...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>推演 4~6 组方案</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customIdea}
                onChange={(e) => setCustomIdea(e.target.value)}
                placeholder="补充核心卖点（如：主角拥有无限推演外挂、幕后大反派、节奏紧凑不圣母等，选填）"
                className="flex-1 px-3 py-1.5 bg-white dark:bg-gray-800 border border-purple-200 dark:border-purple-800/80 rounded-xl text-xs outline-none focus:ring-1 focus:ring-purple-500 placeholder:text-gray-400"
              />
            </div>

            {/* 候选卡片列表 */}
            {candidates.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                {candidates.map((c) => {
                  const isSelected = selectedCandidateId === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-xl border transition flex flex-col justify-between group ${
                        isSelected
                          ? 'bg-purple-50/80 dark:bg-purple-950/60 border-purple-400 dark:border-purple-600 shadow-sm ring-1 ring-purple-400'
                          : 'bg-white dark:bg-gray-800/90 border-gray-200/80 dark:border-gray-700 hover:border-purple-300 dark:hover:border-purple-700'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs text-gray-900 dark:text-gray-100 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition truncate">
                            {c.title}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-medium shrink-0">
                            {c.style}
                          </span>
                        </div>

                        {c.logline && (
                          <div className="text-[11px] font-medium text-purple-700 dark:text-purple-300/90 bg-purple-50/60 dark:bg-purple-950/40 px-2 py-1 rounded-lg">
                            🎯 {c.logline}
                          </div>
                        )}

                        <p className="text-[11px] text-gray-600 dark:text-gray-400 line-clamp-3 leading-relaxed">
                          {c.synopsis}
                        </p>

                        {c.tags && c.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {c.tags.map((t) => (
                              <span
                                key={t}
                                className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 mt-2 border-t border-gray-100 dark:border-gray-700/60 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleApplyCandidate(c)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                            isSelected
                              ? 'bg-purple-600 text-white'
                              : 'bg-gray-100 hover:bg-purple-50 hover:text-purple-600 dark:bg-gray-700 dark:hover:bg-purple-950/60 dark:hover:text-purple-300 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>已填入上方</span>
                            </>
                          ) : (
                            <>
                              <ArrowRight className="w-3 h-3" />
                              <span>一键采纳此方案</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="px-6 py-3.5 border-t border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 flex items-center justify-between">
          <div className="text-[11px] text-gray-400">
            保存后将实时更新左侧大纲树、顶部状态栏并存盘至本地 SQLite
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsBrandingModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium transition text-xs cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              form="project-form"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl btn-lively-primary font-semibold flex items-center gap-2 text-xs disabled:opacity-50 cursor-pointer shadow-md"
            >
              {isSaving ? (
                <>
                  <RotateCw className="w-3.5 h-3.5 animate-spin" />
                  <span>正在保存...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>保存作品信息与简介</span>
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

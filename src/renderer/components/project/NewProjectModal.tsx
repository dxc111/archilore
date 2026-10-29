// ============================================================================
// Archilore — 新建作品工坊弹窗 (NewProjectModal.tsx)
// 支持长篇小说、影视剧本、短篇故事多体裁架构选择，支持选择所属 IP 宇宙
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  BookOpen,
  FileText,
  Sparkles,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
import type { ProjectTemplate } from '@shared/types/index.js';

interface GenreOption {
  id: ProjectTemplate;
  name: string;
  badge: string;
  icon: React.FC<{ className?: string }>;
  description: string;
  defaultPlaceholder: string;
}

const GENRE_OPTIONS: GenreOption[] = [
  {
    id: 'novel',
    name: '长篇',
    badge: '有卷有章',
    icon: BookOpen,
    description: '先有卷，再有章。适合连载和长篇。',
    defaultPlaceholder: '例如：城南旧事',
  },
  {
    id: 'short-story',
    name: '短篇',
    badge: '只有章',
    icon: FileText,
    description: '不需要先建卷，直接写章节。',
    defaultPlaceholder: '例如：暴雨将至',
  },
];

export const NewProjectModal: React.FC = () => {
  const {
    isNewProjectModalOpen,
    setIsNewProjectModalOpen,
    createBlankProject,
  } = useProjectStore();
  const { workspaces, activeWorkspaceId, getActiveWorkspace } = useWorkspaceStore();

  const [name, setName] = useState('');
  const [template, setTemplate] = useState<ProjectTemplate>('novel');
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(activeWorkspaceId || 'default');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const closeModal = () => setIsNewProjectModalOpen(false);
  const dialogRef = useDialog(isNewProjectModalOpen, closeModal);

  // 当弹窗打开时，重置表单为当前激活的系列与默认小说体裁
  useEffect(() => {
    if (isNewProjectModalOpen) {
      setName('');
      setTemplate('novel');
      setTargetWorkspaceId(activeWorkspaceId || 'default');
    }
  }, [isNewProjectModalOpen, activeWorkspaceId]);

  const activeGenre = GENRE_OPTIONS.find((g) => g.id === template) || GENRE_OPTIONS[0];

  const handleCreate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const finalName = name.trim();
    setIsSubmitting(true);
    try {
      await createBlankProject(finalName || undefined, template, targetWorkspaceId);
      showToast(`作品【${finalName || activeGenre.name}】已成功创建！`, 'success');
      setIsNewProjectModalOpen(false);
    } catch (err: any) {
      showToast(`创建作品失败: ${err?.message || err}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isNewProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* 背景遮罩 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
          />

          {/* 弹窗主体 */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.15 }}
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-lg bg-white dark:bg-[#18181B] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden z-10 overscroll-contain outline-none"
          >
            {/* 顶栏 */}
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#5671CB]/10 text-[#5671CB] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="new-project-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    新建创作作品
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    写上书名，选长篇或短篇。
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={closeModal}
                className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-5">
              {/* 1. 书名输入 */}
              <div>
                <label htmlFor="project-title" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  作品书名
                </label>
                <input
                  id="project-title"
                  name="project-title"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={activeGenre.defaultPlaceholder}
                  autoComplete="off"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/60 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#5671CB]/30 focus:border-[#5671CB] transition placeholder:text-zinc-400"
                />
              </div>

              {/* 2. 体裁模板选择 */}
              <div>
                <p className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                  选择创作体裁
                </p>
                <div role="group" aria-label="选择创作体裁" className="grid grid-cols-2 gap-2.5">
                  {GENRE_OPTIONS.map((genre) => {
                    const Icon = genre.icon;
                    const isSelected = template === genre.id;
                    return (
                      <button
                        key={genre.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setTemplate(genre.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition-colors flex flex-col items-start justify-between min-h-[96px] text-left ${
                          isSelected
                            ? 'border-[#5671CB] bg-[#5671CB]/5 dark:bg-[#5671CB]/10 shadow-xs ring-1 ring-[#5671CB]'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/40'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1.5">
                          <Icon
                            className={`w-4 h-4 ${
                              isSelected
                                ? 'text-[#5671CB]'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          />
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              isSelected
                                ? 'bg-[#5671CB]/15 text-[#5671CB]'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                            }`}
                          >
                            {genre.badge}
                          </span>
                        </div>
                        <div className="w-full">
                          <div
                            className={`text-xs font-semibold ${
                              isSelected
                                ? 'text-[#5671CB] dark:text-[#8fa2eb]'
                                : 'text-zinc-800 dark:text-zinc-200'
                            }`}
                          >
                            {genre.name}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-2">
                  {activeGenre.description}
                </p>
              </div>

              {workspaces.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  归入系列
                </label>
                <div className="relative">
                  <select
                    value={targetWorkspaceId}
                    onChange={(e) => setTargetWorkspaceId(e.target.value)}
                    className="w-full appearance-none px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/60 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#5671CB]/30 focus:border-[#5671CB] transition cursor-pointer pr-10"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} {ws.isDefault ? '（默认）' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3 top-3 pointer-events-none" />
                </div>
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1.5">
                  系列里的书共用法则和禁忌词。这本书的人称单独保存。
                </p>
              </div>
              )}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsNewProjectModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-primary px-5 py-2 text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <span>{isSubmitting ? '创建中…' : '创建空白作品'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

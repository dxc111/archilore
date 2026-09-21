// ============================================================================
// Archilore — 新建作品工坊弹窗 (NewProjectModal.tsx)
// 支持长篇小说、影视剧本、短篇故事多体裁架构选择，支持选择所属 IP 宇宙
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  BookOpen,
  Clapperboard,
  FileText,
  Sparkles,
  ChevronDown,
  Layers,
  ArrowRight,
  Upload,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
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
    name: '长篇小说',
    badge: '多卷长篇',
    icon: BookOpen,
    description: '标准卷章宏大架构，包含卷、章两级大纲，适合网文与传统长篇创作',
    defaultPlaceholder: '例如：太初剑仙传、星渊行者...',
  },
  {
    id: 'screenplay',
    name: '影视剧本',
    badge: '戏剧分场',
    icon: Clapperboard,
    description: '标准戏剧三幕式分场结构，优化场面提示与角色对白创作',
    defaultPlaceholder: '例如：雾夜钟楼失踪案、黑客侦探...',
  },
  {
    id: 'short-story',
    name: '短篇故事',
    badge: '轻量创作',
    icon: FileText,
    description: '扁平章节结构，无须繁琐分卷，适合单篇故事、随笔与短篇微小说',
    defaultPlaceholder: '例如：暴雨将至、咖啡馆的陌生人...',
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

  // 当弹窗打开时，重置表单为当前激活的宇宙与默认小说体裁
  useEffect(() => {
    if (isNewProjectModalOpen) {
      setName('');
      setTemplate('novel');
      setTargetWorkspaceId(activeWorkspaceId || 'default');
    }
  }, [isNewProjectModalOpen, activeWorkspaceId]);

  // Escape 键关闭
  useEffect(() => {
    if (!isNewProjectModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNewProjectModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isNewProjectModalOpen, setIsNewProjectModalOpen]);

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
            onClick={() => setIsNewProjectModalOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
          />

          {/* 弹窗主体 */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.15 }}
            className="relative w-full max-w-lg bg-white dark:bg-[#18181B] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden z-10"
          >
            {/* 顶栏 */}
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#5671CB]/10 text-[#5671CB] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    新建创作作品
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    选择作品体裁与归属世界观宇宙，即刻开启大纲与正文
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsNewProjectModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-5">
              {/* 1. 书名输入 */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  作品书名 / 篇名
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={activeGenre.defaultPlaceholder}
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/60 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#5671CB]/30 focus:border-[#5671CB] transition placeholder:text-zinc-400"
                />
              </div>

              {/* 2. 体裁模板选择 */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                  选择创作体裁
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {GENRE_OPTIONS.map((genre) => {
                    const Icon = genre.icon;
                    const isSelected = template === genre.id;
                    return (
                      <div
                        key={genre.id}
                        onClick={() => setTemplate(genre.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition flex flex-col items-start justify-between min-h-[96px] ${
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
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-2">
                  {activeGenre.description}
                </p>
              </div>

              {/* 3. 所属 IP 宇宙 */}
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  归属世界观宇宙 (Workspace)
                </label>
                <div className="relative">
                  <select
                    value={targetWorkspaceId}
                    onChange={(e) => setTargetWorkspaceId(e.target.value)}
                    className="w-full appearance-none px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-900/60 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#5671CB]/30 focus:border-[#5671CB] transition cursor-pointer pr-10"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.name} {ws.isDefault ? '(默认母体宇宙)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-zinc-400 absolute right-3 top-3 pointer-events-none" />
                </div>
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1.5">
                  该作品将继承该宇宙的 L0 世界观公理与该宇宙设置的行文法则。
                </p>
              </div>

              {/* 底部按钮栏 */}
              <div className="flex items-center justify-between gap-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsNewProjectModalOpen(false);
                    useProjectStore.getState().setIsImportModalOpen(true);
                  }}
                  className="text-xs text-[#5671CB] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>导入已有作品 (TXT)</span>
                </button>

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
                    <span>{isSubmitting ? '创建中...' : '立即创建作品'}</span>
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

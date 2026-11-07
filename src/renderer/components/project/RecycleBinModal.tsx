// ============================================================================
// Archilore — 回收站 (RecycleBinModal.tsx)
// 支持【作品回收站】与【章节/分卷回收站】双轨管理
// 提供一键安全恢复、彻底物理粉碎与全局清空能力
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Trash2,
  RotateCcw,
  AlertTriangle,
  X,
  BookOpen,
  Calendar,
  Layers,
  FileText,
  FolderTree,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { showToast } from '../../stores/toast.store';
import { ConfirmPopover } from '../common/ConfirmPopover';
import type { Project, OutlineNode } from '@shared/types/index.js';

type TrashedOutlineNode = OutlineNode & {
  projectName?: string;
  parentTitle?: string;
};

export const RecycleBinModal: React.FC = () => {
  const {
    isRecycleBinModalOpen,
    setIsRecycleBinModalOpen,
    currentProject,
    fetchTrashProjects,
    restoreProject,
    destroyProject,
    clearTrashProjects,
  } = useProjectStore();

  const {
    fetchTrashNodes,
    restoreNode,
    destroyNode,
    clearTrashNodes,
  } = useOutlineStore();

  const series = useSeriesStore((state) => state.series);

  const [activeTab, setActiveTab] = useState<'projects' | 'chapters'>('projects');
  const [trashedProjects, setTrashedProjects] = useState<Project[]>([]);
  const [trashedNodes, setTrashedNodes] = useState<TrashedOutlineNode[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [destroyConfirmId, setDestroyConfirmId] = useState<string | null>(null);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  const loadTrash = async () => {
    setIsLoading(true);
    try {
      const [projList, nodeList] = await Promise.all([
        fetchTrashProjects(),
        fetchTrashNodes(),
      ]);
      setTrashedProjects(projList);
      setTrashedNodes(nodeList as TrashedOutlineNode[]);
    } catch (err) {
      console.error('Failed to load trash data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isRecycleBinModalOpen) {
      setDestroyConfirmId(null);
      setIsClearConfirmOpen(false);
      loadTrash();
    }
  }, [isRecycleBinModalOpen]);

  // Escape 键关闭
  useEffect(() => {
    if (!isRecycleBinModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsRecycleBinModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRecycleBinModalOpen, setIsRecycleBinModalOpen]);

  // 作品恢复
  const handleRestoreProject = async (p: Project) => {
    try {
      await restoreProject(p.id);
      showToast(`作品【${p.name}】已成功恢复到书架！`, 'success');
      await loadTrash();
    } catch (err: any) {
      showToast(`恢复作品失败: ${err?.message || err}`, 'error');
    }
  };

  // 作品彻底永久物理删除
  const handleDestroyProject = async (p: Project) => {
    try {
      await destroyProject(p.id);
      showToast(`作品【${p.name}】已被彻底永久删除`, 'success');
      setDestroyConfirmId(null);
      await loadTrash();
    } catch (err: any) {
      showToast(`删除作品失败: ${err?.message || err}`, 'error');
    }
  };

  // 章节/分卷恢复
  const handleRestoreNode = async (n: TrashedOutlineNode) => {
    try {
      await restoreNode(n.id, n.projectId);
      showToast(`${n.level === 'volume' ? '分卷' : '章节'}【${n.title}】已成功恢复到大纲！`, 'success');
      await loadTrash();
    } catch (err: any) {
      showToast(`恢复失败: ${err?.message || err}`, 'error');
    }
  };

  // 章节/分卷彻底物理删除
  const handleDestroyNode = async (n: TrashedOutlineNode) => {
    try {
      await destroyNode(n.id, n.projectId);
      showToast(`${n.level === 'volume' ? '分卷' : '章节'}【${n.title}】已彻底删除`, 'success');
      setDestroyConfirmId(null);
      await loadTrash();
    } catch (err: any) {
      showToast(`删除失败: ${err?.message || err}`, 'error');
    }
  };

  // 一键清空回收站
  const handleClearCurrentTrash = async () => {
    setIsClearConfirmOpen(false);
    try {
      if (activeTab === 'projects') {
        await clearTrashProjects();
        showToast('作品回收站已全部清空', 'success');
      } else {
        await clearTrashNodes();
        showToast('分卷与章节回收站已全部清空', 'success');
      }
      await loadTrash();
    } catch (err: any) {
      showToast(`清空失败: ${err?.message || err}`, 'error');
    }
  };

  const formatDeletedTime = (dateStr?: string | null) => {
    if (!dateStr) return '未知时间';
    try {
      const d = new Date(dateStr);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(
        d.getMinutes()
      ).padStart(2, '0')}`;
    } catch {
      return dateStr;
    }
  };

  const getSeriesLabel = (seriesId: string | null) => {
    const owner = series.find((item) => item.id === seriesId);
    return owner ? `系列《${owner.name}》` : '单本书';
  };

  const getGenreLabel = (template?: string) => {
    if (template === 'screenplay') return '影视剧本';
    if (template === 'short-story') return '短篇故事';
    return '长篇小说';
  };

  const currentTabCount = activeTab === 'projects' ? trashedProjects.length : trashedNodes.length;

  return (
    <AnimatePresence>
      {isRecycleBinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* 背景遮罩 */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsRecycleBinModalOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
          />

          {/* 弹窗主体 */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.15 }}
            className="relative w-full max-w-2xl bg-white dark:bg-[#18181B] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden z-10 flex flex-col max-h-[85vh]"
          >
            {/* 顶栏 */}
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    创作资产回收站
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    被删除的作品或章节在此暂存，支持一键无损撤回或彻底物理粉碎
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* 一键清空回收站按钮 */}
                {currentTabCount > 0 && (
                  <div className="relative">
                    <button
                      onClick={() => setIsClearConfirmOpen(true)}
                      className="px-2.5 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition flex items-center gap-1 cursor-pointer font-medium"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清空{activeTab === 'projects' ? '作品' : '章节'}</span>
                    </button>

                    <ConfirmPopover
                      isOpen={isClearConfirmOpen}
                      onClose={() => setIsClearConfirmOpen(false)}
                      onConfirm={handleClearCurrentTrash}
                      title={`确认清空${activeTab === 'projects' ? '已删作品' : '已删章节'}？`}
                      description={
                        <span>
                          清空后，所有被删{activeTab === 'projects' ? '作品' : '分卷与章节'}的正文草稿及物理磁盘存储将被<strong className="text-rose-600 dark:text-rose-400">永久彻底抹除</strong>，无法撤销。
                        </span>
                      }
                      confirmText="彻底清空"
                    />
                  </div>
                )}

                <button
                  onClick={() => setIsRecycleBinModalOpen(false)}
                  className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 双轨分类 Tab 切换栏 */}
            <div className="flex items-center gap-1 px-6 pt-3 pb-2 border-b border-zinc-100 dark:border-zinc-800 shrink-0 bg-zinc-50/50 dark:bg-zinc-900/30">
              <button
                onClick={() => {
                  setActiveTab('projects');
                  setDestroyConfirmId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'projects'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs border border-zinc-200/80 dark:border-zinc-700'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/50'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>已删作品</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                    activeTab === 'projects'
                      ? 'bg-zinc-100 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                      : 'bg-zinc-200/60 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {trashedProjects.length}
                </span>
              </button>

              <button
                onClick={() => {
                  setActiveTab('chapters');
                  setDestroyConfirmId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'chapters'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs border border-zinc-200/80 dark:border-zinc-700'
                    : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/50'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>已删章节与分卷</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-semibold ${
                    activeTab === 'chapters'
                      ? 'bg-zinc-100 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                      : 'bg-zinc-200/60 dark:bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {trashedNodes.length}
                </span>
              </button>
            </div>

            {/* 列表区 */}
            <div className="p-6 overflow-y-auto flex-1 space-y-2.5">
              {isLoading ? (
                <div className="py-16 text-center text-xs text-zinc-400">
                  正在加载回收站资产...
                </div>
              ) : activeTab === 'projects' ? (
                /* 作品回收站列表 */
                trashedProjects.length === 0 ? (
                  <div className="py-16 text-center space-y-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto text-zinc-400 dark:text-zinc-500">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      作品回收站是空的
                    </p>
                    <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                      当你从书架或作品栏删除作品时，作品会自动在此安全暂存。
                    </p>
                  </div>
                ) : (
                  trashedProjects.map((p) => {
                    const isConfirming = destroyConfirmId === p.id;
                    return (
                      <div
                        key={p.id}
                        className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 flex items-center justify-between gap-4 transition hover:border-zinc-300 dark:hover:border-zinc-700"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <BookOpen className="w-4 h-4 text-zinc-400 shrink-0" />
                            <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                              {p.name}
                            </h4>
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 shrink-0">
                              {getGenreLabel(p.template)}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-zinc-400 dark:text-zinc-500">
                            <span className="flex items-center gap-1">
                              <Layers className="w-3 h-3" />
                              <span>{getSeriesLabel(p.seriesId)}</span>
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              <span>移入时间: {formatDeletedTime(p.deletedAt)}</span>
                            </span>
                          </div>
                        </div>

                        {/* 操作按钮区 */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isConfirming ? (
                            <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-lg border border-rose-200 dark:border-rose-900">
                              <span className="text-[11px] text-rose-600 dark:text-rose-300 px-1 font-medium">
                                确定彻底删除？
                              </span>
                              <button
                                onClick={() => handleDestroyProject(p)}
                                className="px-2 py-1 text-xs font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 transition cursor-pointer shadow-2xs"
                              >
                                确认
                              </button>
                              <button
                                onClick={() => setDestroyConfirmId(null)}
                                className="px-2 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded transition cursor-pointer"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => handleRestoreProject(p)}
                                className="px-3 py-1.5 text-xs font-medium text-accent dark:text-accent-ink hover:bg-accent/10 rounded-lg transition flex items-center gap-1 cursor-pointer"
                                title="将作品恢复到书架"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>恢复</span>
                              </button>
                              <button
                                onClick={() => setDestroyConfirmId(p.id)}
                                className="p-1.5 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                                title="彻底物理删除此作品（不可恢复）"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              ) : (
                /* 章节与分卷回收站列表 */
                trashedNodes.length === 0 ? (
                  <div className="py-16 text-center space-y-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto text-zinc-400 dark:text-zinc-500">
                      <FileText className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                      章节与分卷回收站是空的
                    </p>
                    <p className="text-xs text-zinc-400 max-w-xs mx-auto">
                      当你从篇卷大纲树删除分卷或章节时，正文将完好留存，在此提供一键撤回。
                    </p>
                  </div>
                ) : (
                  trashedNodes.map((n) => {
                    const isConfirming = destroyConfirmId === n.id;
                    const isVol = n.level === 'volume';
                    return (
                      <div
                        key={n.id}
                        className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-900/40 flex items-center justify-between gap-4 transition hover:border-zinc-300 dark:hover:border-zinc-700"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            {isVol ? (
                              <FolderTree className="w-4 h-4 text-amber-500 shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-zinc-400 shrink-0" />
                            )}
                            <h4 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                              {n.title}
                            </h4>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${
                                isVol
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                  : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                              }`}
                            >
                              {isVol ? '分卷' : '章节'}
                            </span>
                            {!isVol && (
                              <span className="text-[11px] text-zinc-400">
                                {n.wordCount.toLocaleString()} 字
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 text-xs text-zinc-400 dark:text-zinc-500">
                            <span className="flex items-center gap-1 truncate max-w-[140px]">
                              <BookOpen className="w-3 h-3 shrink-0" />
                              <span className="truncate">{n.projectName || '未知作品'}</span>
                            </span>
                            {n.parentTitle && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-1 truncate max-w-[120px]">
                                  <FolderTree className="w-3 h-3 shrink-0" />
                                  <span className="truncate">所属: {n.parentTitle}</span>
                                </span>
                              </>
                            )}
                            <span>•</span>
                            <span className="flex items-center gap-1 shrink-0">
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>移入时间: {formatDeletedTime(n.deletedAt)}</span>
                            </span>
                          </div>
                        </div>

                        {/* 操作按钮区 */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isConfirming ? (
                            <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 p-1 rounded-lg border border-rose-200 dark:border-rose-900">
                              <span className="text-[11px] text-rose-600 dark:text-rose-300 px-1 font-medium">
                                确定物理粉碎？
                              </span>
                              <button
                                onClick={() => handleDestroyNode(n)}
                                className="px-2 py-1 text-xs font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 transition cursor-pointer shadow-2xs"
                              >
                                确认
                              </button>
                              <button
                                onClick={() => setDestroyConfirmId(null)}
                                className="px-2 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded transition cursor-pointer"
                              >
                                取消
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => handleRestoreNode(n)}
                                className="px-3 py-1.5 text-xs font-medium text-accent dark:text-accent-ink hover:bg-accent/10 rounded-lg transition flex items-center gap-1 cursor-pointer"
                                title="恢复到篇卷大纲树"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>恢复</span>
                              </button>
                              <button
                                onClick={() => setDestroyConfirmId(n.id)}
                                className="p-1.5 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                                title="彻底物理删除此节点及其正文草稿（不可恢复）"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )
              )}
            </div>

            {/* 底栏 */}
            <div className="px-6 py-3.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-400 dark:text-zinc-500 shrink-0 bg-zinc-50/50 dark:bg-zinc-900/50">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {activeTab === 'projects'
                    ? '恢复作品后可随时继续编辑大纲与正文'
                    : '恢复章节时，若所属分卷也已被删将自动联动恢复'}
                </span>
              </span>
              <button
                onClick={() => setIsRecycleBinModalOpen(false)}
                className="px-4 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                关闭
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

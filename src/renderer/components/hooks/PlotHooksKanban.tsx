// ============================================================================
// Archilore — 伏笔暗线与埋坑填坑全生命周期看板 (PlotHooksKanban.tsx)
// 剧情叙事债务治理：埋设 -> 投喂递进 -> 填坑收束 -> 滞留超期预警
// ============================================================================

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Anchor,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  X,
  BookOpen,
  Sparkles,
  Trash2,
  Edit3,
  Link,
  ChevronRight,
  Flame,
  ShieldAlert,
  RotateCcw,
  TrendingUp,
} from 'lucide-react';
import { useHookStore } from '../../stores/hook.store';
import { usePacingStore } from '../../stores/pacing.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { useDialog } from '../common/useDialog';
import type {
  PlotHook,
  HookCategory,
  HookImportance,
  HookStatus,
  OutlineNode,
} from '@shared/types/index.js';

const CATEGORY_MAP: Record<HookCategory, { label: string; color: string }> = {
  main_mystery: { label: '主线秘辛', color: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800' },
  character_secret: { label: '角色隐秘', color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800' },
  chekhov_gun: { label: '契诃夫之枪', color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800' },
  countdown: { label: '约定倒计时', color: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800' },
  world_lore: { label: '神话残卷', color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800' },
};

const IMPORTANCE_MAP: Record<HookImportance, { label: string; badge: string }> = {
  vital: { label: '核心主线', badge: 'bg-rose-500 text-white' },
  major: { label: '重要支线', badge: 'bg-[#5671CB] text-white' },
  minor: { label: '趣味伏笔', badge: 'bg-zinc-400 text-white' },
};

export const PlotHooksKanban: React.FC = () => {
  const {
    hooks,
    isKanbanOpen,
    setIsKanbanOpen,
    activeCategoryFilter,
    setActiveCategoryFilter,
    activeImportanceFilter,
    setActiveImportanceFilter,
    searchQuery,
    setSearchQuery,
    createHook,
    updateHook,
    deleteHook,
    addBreadcrumb,
    resolveHook,
  } = useHookStore();

  const { currentProject } = useProjectStore();
  const { roots, activeNodeId, setActiveNodeId } = useOutlineStore();

  const allNodes = useMemo(() => {
    const list: OutlineNode[] = [];
    const traverse = (items: OutlineNode[]) => {
      for (const item of items) {
        list.push(item);
        if (item.children && item.children.length > 0) {
          traverse(item.children);
        }
      }
    };
    traverse(roots);
    return list;
  }, [roots]);

  // 弹窗状态
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isBreadcrumbModalOpen, setIsBreadcrumbModalOpen] = useState(false);
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false);
  const [activeHookForAction, setActiveHookForAction] = useState<PlotHook | null>(null);

  // 表单状态
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<HookCategory>('main_mystery');
  const [newImportance, setNewImportance] = useState<HookImportance>('major');
  const [newPlantedNodeId, setNewPlantedNodeId] = useState<string>('');
  const [newExpectedNodeId, setNewExpectedNodeId] = useState<string>('');

  const [breadcrumbNote, setBreadcrumbNote] = useState('');
  const [breadcrumbNodeId, setBreadcrumbNodeId] = useState('');

  const [resolveNotes, setResolveNotes] = useState('');
  const [resolveNodeId, setResolveNodeId] = useState('');

  const closeTopLayer = () => {
    if (isCreateModalOpen) {
      setIsCreateModalOpen(false);
      return;
    }
    if (isBreadcrumbModalOpen) {
      setIsBreadcrumbModalOpen(false);
      return;
    }
    if (isResolveModalOpen) {
      setIsResolveModalOpen(false);
      return;
    }
    setIsKanbanOpen(false);
  };
  const dialogRef = useDialog(isKanbanOpen, closeTopLayer);

  if (!isKanbanOpen) return null;

  // 筛选过滤
  const filteredHooks = hooks.filter((h) => {
    if (activeCategoryFilter !== 'all' && h.category !== activeCategoryFilter) return false;
    if (activeImportanceFilter !== 'all' && h.importance !== activeImportanceFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return h.title.toLowerCase().includes(q) || h.content.toLowerCase().includes(q);
    }
    return true;
  });

  // 四列分组
  const plantedCol = filteredHooks.filter((h) => h.status === 'planted');
  const hintedCol = filteredHooks.filter((h) => h.status === 'hinted');
  const overdueCol = filteredHooks.filter((h) => h.status === 'overdue');
  const resolvedCol = filteredHooks.filter((h) => h.status === 'resolved');

  // 提交新建
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProject || !newTitle.trim()) return;
    const ok = await createHook({
      projectId: currentProject.id,
      title: newTitle.trim(),
      content: newContent.trim(),
      category: newCategory,
      importance: newImportance,
      plantedNodeId: newPlantedNodeId || activeNodeId || null,
      expectedNodeId: newExpectedNodeId || null,
    });
    if (ok) {
      setIsCreateModalOpen(false);
      setNewTitle('');
      setNewContent('');
      setNewPlantedNodeId('');
      setNewExpectedNodeId('');
    }
  };

  // 提交追加线索
  const handleAddBreadcrumbSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProject || !activeHookForAction || !breadcrumbNote.trim()) return;
    const ok = await addBreadcrumb(
      activeHookForAction.id,
      breadcrumbNodeId || activeNodeId || '',
      breadcrumbNote.trim(),
      currentProject.id
    );
    if (ok) {
      setIsBreadcrumbModalOpen(false);
      setBreadcrumbNote('');
      setActiveHookForAction(null);
    }
  };

  // 提交填坑收束
  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProject || !activeHookForAction) return;
    const ok = await resolveHook(
      activeHookForAction.id,
      resolveNodeId || activeNodeId || '',
      resolveNotes.trim(),
      currentProject.id
    );
    if (ok) {
      setIsResolveModalOpen(false);
      setResolveNotes('');
      setActiveHookForAction(null);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hooks-dialog-title"
        tabIndex={-1}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={(event) => {
          if (event.target === event.currentTarget) setIsKanbanOpen(false);
        }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-xs overscroll-contain outline-none"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: 'spring', duration: 0.24, bounce: 0.12 }}
          onClick={(event) => event.stopPropagation()}
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden"
        >
          {/* 顶栏控制条 */}
          <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center shrink-0 bg-gray-50/50 dark:bg-gray-800/30">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center border border-amber-500/20">
                <Anchor className="w-4 h-4" />
              </div>
              <div>
                <h2 id="hooks-dialog-title" className="text-sm font-semibold flex items-center gap-2">
                  <span>伏笔</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-medium">
                    伏笔暗线跟踪
                  </span>
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  全生命周期跟踪主线秘辛、契诃夫之枪与约定倒计时，彻底告别烂尾与断档遗忘
                </p>
              </div>
            </div>

            {/* 状态统计指示胶囊 */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-3 py-1 bg-gray-100 dark:bg-gray-800 rounded-xl text-[11px] text-gray-600 dark:text-gray-300">
                <span>总计: <b>{hooks.length}</b></span>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <span className="text-purple-600 dark:text-purple-400">待解: <b>{plantedCol.length}</b></span>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <span className="text-blue-600 dark:text-blue-400">推进: <b>{hintedCol.length}</b></span>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <span className="text-emerald-600 dark:text-emerald-400">已填: <b>{resolvedCol.length}</b></span>
                {overdueCol.length > 0 && (
                  <>
                    <span className="text-gray-300 dark:text-gray-600">|</span>
                    <span className="text-rose-600 dark:text-rose-400 font-bold flex items-center gap-0.5">
                      <AlertTriangle className="w-3 h-3" />
                      超期: {overdueCol.length}
                    </span>
                  </>
                )}
              </div>

              <button
                onClick={() => {
                  setNewPlantedNodeId(activeNodeId || '');
                  setIsCreateModalOpen(true);
                }}
                className="px-3.5 py-1.5 btn-primary rounded-xl font-medium shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>埋下新伏笔</span>
              </button>

              <button
                onClick={() => {
                  setIsKanbanOpen(false);
                  if (currentProject) {
                    usePacingStore.getState().analyzeProject(currentProject.id);
                  }
                  usePacingStore.getState().setIsPacingModalOpen(true);
                }}
                className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 rounded-xl font-medium shadow-xs transition flex items-center gap-1.5 text-xs"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>爽点心流评估</span>
              </button>

              <button
                type="button"
                aria-label="关闭"
                onClick={() => setIsKanbanOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-lg hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 筛选与搜索工具条 */}
          <div className="px-4 py-2.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-gray-900">
            <div className="flex items-center gap-2">
              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索伏笔名称或线索内容..."
                  className="w-full pl-8 pr-3 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-amber-500 text-[11px]"
                />
              </div>

              {/* 分类筛选 */}
              <select
                value={activeCategoryFilter}
                onChange={(e) => setActiveCategoryFilter(e.target.value as any)}
                className="px-2.5 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-[11px]"
              >
                <option value="all">全部分类</option>
                <option value="main_mystery">主线秘辛</option>
                <option value="character_secret">角色隐秘</option>
                <option value="chekhov_gun">契诃夫之枪</option>
                <option value="countdown">约定倒计时</option>
                <option value="world_lore">神话残卷</option>
              </select>

              {/* 重要度筛选 */}
              <select
                value={activeImportanceFilter}
                onChange={(e) => setActiveImportanceFilter(e.target.value as any)}
                className="px-2.5 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-[11px]"
              >
                <option value="all">全部重要度</option>
                <option value="vital">核心主线</option>
                <option value="major">重要支线</option>
                <option value="minor">趣味伏笔</option>
              </select>
            </div>

            <div className="text-[11px] text-gray-400 flex items-center gap-2">
              <span>当前章节: <b>{allNodes.find((n) => n.id === activeNodeId)?.title || '未选定'}</b></span>
            </div>
          </div>

          {/* 四列看板主体 */}
          <div className="flex-1 p-4 overflow-x-auto grid grid-cols-4 gap-3.5 bg-gray-100/60 dark:bg-gray-950/40 min-h-0">
            {/* 第 1 列：待解悬念 */}
            <KanbanColumn
              title="待解悬念 (Planted)"
              count={plantedCol.length}
              colorBorder="border-t-purple-500"
              bgColor="bg-purple-50/30 dark:bg-purple-950/10"
              emptyHint="暂无待解伏笔，可在创作新剧情时埋下悬念"
              hooks={plantedCol}
              onAddBreadcrumb={(h) => {
                setActiveHookForAction(h);
                setBreadcrumbNodeId(activeNodeId || '');
                setIsBreadcrumbModalOpen(true);
              }}
              onResolve={(h) => {
                setActiveHookForAction(h);
                setResolveNodeId(activeNodeId || '');
                setIsResolveModalOpen(true);
              }}
              onDelete={(h) => currentProject && deleteHook(h.id, currentProject.id)}
              onJumpNode={(nid) => {
                setActiveNodeId(nid);
                setIsKanbanOpen(false);
              }}
            />

            {/* 第 2 列：线索推进中 */}
            <KanbanColumn
              title="线索推进中 (Hinted)"
              count={hintedCol.length}
              colorBorder="border-t-blue-500"
              bgColor="bg-blue-50/30 dark:bg-blue-950/10"
              emptyHint="暂无正在递进的暗线，投喂新线索可激活"
              hooks={hintedCol}
              onAddBreadcrumb={(h) => {
                setActiveHookForAction(h);
                setBreadcrumbNodeId(activeNodeId || '');
                setIsBreadcrumbModalOpen(true);
              }}
              onResolve={(h) => {
                setActiveHookForAction(h);
                setResolveNodeId(activeNodeId || '');
                setIsResolveModalOpen(true);
              }}
              onDelete={(h) => currentProject && deleteHook(h.id, currentProject.id)}
              onJumpNode={(nid) => {
                setActiveNodeId(nid);
                setIsKanbanOpen(false);
              }}
            />

            {/* 第 3 列：🚨 滞留超期预警 */}
            <KanbanColumn
              title="尚未回收"
              count={overdueCol.length}
              colorBorder="border-t-zinc-300"
              bgColor="bg-zinc-50/40 dark:bg-zinc-900/20"
              emptyHint="隔了多少章都不会把伏笔判成失败。未回收的留在前面，只显示尚未回收。"
              isWarningCol
              hooks={overdueCol}
              onAddBreadcrumb={(h) => {
                setActiveHookForAction(h);
                setBreadcrumbNodeId(activeNodeId || '');
                setIsBreadcrumbModalOpen(true);
              }}
              onResolve={(h) => {
                setActiveHookForAction(h);
                setResolveNodeId(activeNodeId || '');
                setIsResolveModalOpen(true);
              }}
              onDelete={(h) => currentProject && deleteHook(h.id, currentProject.id)}
              onJumpNode={(nid) => {
                setActiveNodeId(nid);
                setIsKanbanOpen(false);
              }}
            />

            {/* 第 4 列：已圆满填坑 */}
            <KanbanColumn
              title="已圆满填坑 (Resolved)"
              count={resolvedCol.length}
              colorBorder="border-t-emerald-500"
              bgColor="bg-emerald-50/30 dark:bg-emerald-950/10"
              emptyHint="已回收并揭示真相的伏笔将汇聚于此"
              isResolvedCol
              hooks={resolvedCol}
              onAddBreadcrumb={() => {}}
              onResolve={() => {}}
              onDelete={(h) => currentProject && deleteHook(h.id, currentProject.id)}
              onJumpNode={(nid) => {
                setActiveNodeId(nid);
                setIsKanbanOpen(false);
              }}
            />
          </div>
        </motion.div>

        {/* 弹窗 1：埋下新伏笔 */}
        {isCreateModalOpen && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setIsCreateModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="埋下伏笔"
              onClick={(event) => event.stopPropagation()}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 w-full max-w-md shadow-2xl"
            >
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                <Anchor className="w-4 h-4 text-amber-500" />
                <span>埋下一处伏笔</span>
              </h3>

              <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">伏笔标题 / 核心代号 *</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="如：黑市拍卖会上的残缺青铜小鼎"
                    className="w-full px-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">伏笔类型</label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none"
                    >
                      <option value="main_mystery">主线核心秘辛</option>
                      <option value="character_secret">角色隐秘动机</option>
                      <option value="chekhov_gun">契诃夫之枪 (机缘道具)</option>
                      <option value="countdown">约定/危机倒计时</option>
                      <option value="world_lore">世界观失落神话</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">重要度等级</label>
                    <select
                      value={newImportance}
                      onChange={(e) => setNewImportance(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none"
                    >
                      <option value="vital">核心主线 (必填/严密监控)</option>
                      <option value="major">重要支线 (卷级波澜)</option>
                      <option value="minor">趣味彩蛋 (轻量呼应)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold mb-1">埋设所在章节</label>
                    <select
                      value={newPlantedNodeId}
                      onChange={(e) => setNewPlantedNodeId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none truncate"
                    >
                      <option value="">-- 当前章节或不限 --</option>
                      {allNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">预期填坑章节 (预警锚点)</label>
                    <select
                      value={newExpectedNodeId}
                      onChange={(e) => setNewExpectedNodeId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none truncate"
                    >
                      <option value="">-- 暂未设定具体终点 --</option>
                      {allNodes.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">详细线索描述与预期爽点</label>
                  <textarea
                    rows={3}
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder="简述埋下的线索细节，比如：小鼎内部刻有极古老的雷纹，待到第三卷渡劫时作为替劫底牌爆发打脸..."
                    className="w-full p-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-3.5 py-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 btn-primary rounded-xl font-medium shadow-xs transition cursor-pointer"
                  >
                    确认埋设
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 弹窗 2：投喂线索 (Add Breadcrumb) */}
        {isBreadcrumbModalOpen && activeHookForAction && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setIsBreadcrumbModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="追加线索"
              onClick={(event) => event.stopPropagation()}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 w-full max-w-md shadow-2xl"
            >
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-2">
                <Link className="w-4 h-4 text-blue-500" />
                <span>追加线索</span>
              </h3>
              <p className="text-[11px] text-gray-500 mb-3">
                为【{activeHookForAction.title}】登记一次情节推进，刷新沉睡计时，维持读者期待感。
              </p>

              <form onSubmit={handleAddBreadcrumbSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">发生章节</label>
                  <select
                    value={breadcrumbNodeId}
                    onChange={(e) => setBreadcrumbNodeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none"
                  >
                    {allNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">新情报 / 线索笔记 *</label>
                  <textarea
                    rows={3}
                    required
                    value={breadcrumbNote}
                    onChange={(e) => setBreadcrumbNote(e.target.value)}
                    placeholder="如：在药王宗古籍中查到了关于小鼎雷纹的侧面印证，反派二长老的神色有异..."
                    className="w-full p-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsBreadcrumbModalOpen(false)}
                    className="px-3.5 py-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 btn-primary rounded-xl font-medium shadow-xs transition cursor-pointer"
                  >
                    追加推进
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 弹窗 3：填坑收束 (Resolve Hook) */}
        {isResolveModalOpen && activeHookForAction && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setIsResolveModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="收束伏笔"
              onClick={(event) => event.stopPropagation()}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 w-full max-w-md shadow-2xl"
            >
              <h3 className="text-sm font-semibold flex items-center gap-2 mb-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>收束这处伏笔</span>
              </h3>
              <p className="text-[11px] text-gray-500 mb-3">
                兑现【{activeHookForAction.title}】的伏笔契约，给读者以超预期的认知或战力爽感爆发。
              </p>

              <form onSubmit={handleResolveSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">回收所在章节</label>
                  <select
                    value={resolveNodeId}
                    onChange={(e) => setResolveNodeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none"
                  >
                    {allNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">填坑收束说明与高潮爽点反馈</label>
                  <textarea
                    rows={3}
                    value={resolveNotes}
                    onChange={(e) => setResolveNotes(e.target.value)}
                    placeholder="说明本坑如何圆满填上，如：小鼎在雷劫中吸收九天神雷晋升本命灵宝，当场震慑全场宗门老祖..."
                    className="w-full p-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsResolveModalOpen(false)}
                    className="px-3.5 py-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-medium shadow-sm transition"
                  >
                    完成填坑
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

// ============================================================================
// 单列看板组件
// ============================================================================

interface KanbanColumnProps {
  title: string;
  count: number;
  colorBorder: string;
  bgColor: string;
  emptyHint: string;
  hooks: PlotHook[];
  isWarningCol?: boolean;
  isResolvedCol?: boolean;
  onAddBreadcrumb: (hook: PlotHook) => void;
  onResolve: (hook: PlotHook) => void;
  onDelete: (hook: PlotHook) => void;
  onJumpNode: (nodeId: string) => void;
}

const KanbanColumn: React.FC<KanbanColumnProps> = ({
  title,
  count,
  colorBorder,
  bgColor,
  emptyHint,
  hooks,
  isWarningCol,
  isResolvedCol,
  onAddBreadcrumb,
  onResolve,
  onDelete,
  onJumpNode,
}) => {
  const [confirmDeleteHookId, setConfirmDeleteHookId] = useState<string | null>(null);

  return (
    <div
      className={`rounded-2xl border border-gray-200/80 dark:border-gray-800 border-t-4 ${colorBorder} ${bgColor} flex flex-col overflow-hidden shadow-xs`}
    >
      <div className="p-3 border-b border-gray-200/60 dark:border-gray-800 flex justify-between items-center bg-white/60 dark:bg-gray-900/60">
        <span className="font-bold text-[12px] flex items-center gap-1.5">
          {title}
        </span>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            isWarningCol && count > 0
              ? 'bg-rose-500 text-white animate-pulse'
              : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300'
          }`}
        >
          {count}
        </span>
      </div>

      <div className="flex-1 p-2.5 space-y-2.5 overflow-y-auto">
        {hooks.length === 0 ? (
          <div className="h-44 flex flex-col items-center justify-center text-center text-gray-400 p-4 border border-dashed border-gray-200 dark:border-gray-800 rounded-xl text-[11px] leading-relaxed">
            <span>{emptyHint}</span>
          </div>
        ) : (
          hooks.map((h) => (
            <div
              key={h.id}
              className={`p-3 rounded-xl border bg-white dark:bg-gray-900 shadow-sm transition hover:shadow-md ${
                isWarningCol
                  ? 'border-rose-300 dark:border-rose-900/60 ring-1 ring-rose-500/20'
                  : 'border-gray-200/80 dark:border-gray-800'
              }`}
            >
              {/* 卡片头部标签 */}
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <div className="flex items-center gap-1.5 truncate">
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-md font-semibold border ${
                      CATEGORY_MAP[h.category]?.color || ''
                    }`}
                  >
                    {CATEGORY_MAP[h.category]?.label || h.category}
                  </span>
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded-md font-bold ${
                      IMPORTANCE_MAP[h.importance]?.badge || ''
                    }`}
                  >
                    {IMPORTANCE_MAP[h.importance]?.label || h.importance}
                  </span>
                </div>

                {/* 预警徽章 */}
                {!isResolvedCol && h.status !== 'abandoned' && (
                  <span
                    className="text-[9px] px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-800 text-gray-500"
                    title="没有计划回收点时只标明尚未回收"
                  >
                    尚未回收
                  </span>
                )}
              </div>

              {/* 标题 */}
              <h4 className="font-bold text-[12px] text-gray-900 dark:text-gray-100 leading-snug mb-1">
                {h.title}
              </h4>

              {/* 描述内容 */}
              {h.content && (
                <p className="text-[11px] text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed mb-2">
                  {h.content}
                </p>
              )}

              {/* 章节关联锚点 */}
              <div className="space-y-1 mb-2.5 text-[10px] text-gray-500 bg-gray-50 dark:bg-gray-800/60 p-2 rounded-lg">
                {h.plantedNodeTitle && (
                  <div
                    onClick={() => h.plantedNodeId && onJumpNode(h.plantedNodeId)}
                    className="flex items-center justify-between cursor-pointer hover:text-[#5671CB] dark:hover:text-[#9cb1f7] truncate"
                  >
                    <span className="truncate">📍 埋于: {h.plantedNodeTitle}</span>
                    <ChevronRight className="w-3 h-3 shrink-0" />
                  </div>
                )}
                {h.expectedNodeTitle && !isResolvedCol && (
                  <div className="text-amber-600 dark:text-amber-400 truncate">
                    🎯 预期收束: {h.expectedNodeTitle}
                  </div>
                )}
                {h.resolvedNodeTitle && (
                  <div
                    onClick={() => h.resolvedNodeId && onJumpNode(h.resolvedNodeId)}
                    className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-between cursor-pointer truncate"
                  >
                    <span className="truncate">🎉 填于: {h.resolvedNodeTitle}</span>
                    <ChevronRight className="w-3 h-3 shrink-0" />
                  </div>
                )}
              </div>

              {/* 投喂线索链记录 */}
              {h.breadcrumbs && h.breadcrumbs.length > 0 && (
                <div className="mb-2.5 pt-1 border-t border-gray-100 dark:border-gray-800">
                  <div className="text-[10px] text-gray-400 font-semibold mb-1 flex items-center gap-1">
                    <Link className="w-2.5 h-2.5 text-blue-500" />
                    <span>线索链 ({h.breadcrumbs.length} 次递进):</span>
                  </div>
                  <div className="space-y-1">
                    {h.breadcrumbs.slice(-2).map((b, i) => (
                      <div
                        key={i}
                        className="text-[10px] bg-blue-50/50 dark:bg-blue-950/20 text-blue-800 dark:text-blue-300 p-1.5 rounded border border-blue-100 dark:border-blue-900/40 truncate"
                        title={b.note}
                      >
                        {b.nodeTitle ? `[${b.nodeTitle}] ` : ''}
                        {b.note}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 收束说明 */}
              {h.resolutionNotes && (
                <div className="mb-2.5 p-1.5 rounded bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 text-[10px] leading-relaxed border border-emerald-100 dark:border-emerald-900/40">
                  <b>收束回甘:</b> {h.resolutionNotes}
                </div>
              )}

              {/* 卡片底栏操作按钮 */}
              <div className="flex items-center justify-between pt-1 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-1">
                  {!isResolvedCol && (
                    <>
                      <button
                        onClick={() => onAddBreadcrumb(h)}
                        className="px-2 py-1 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-400 rounded-lg text-[10px] font-medium transition flex items-center gap-1"
                        title="在当前章节补充一条新线索或细节"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>投喂线索</span>
                      </button>

                      <button
                        onClick={() => onResolve(h)}
                        className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 rounded-lg text-[10px] font-medium transition flex items-center gap-1"
                        title="收束伏笔，完成填坑"
                      >
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>填坑</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="relative">
                  <button
                    onClick={() => setConfirmDeleteHookId(confirmDeleteHookId === h.id ? null : h.id)}
                    className={`p-1 rounded transition cursor-pointer ${
                      confirmDeleteHookId === h.id
                        ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/40'
                        : 'text-gray-400 hover:text-rose-500'
                    }`}
                    title="删除伏笔记录"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>

                  <ConfirmPopover
                    isOpen={confirmDeleteHookId === h.id}
                    onClose={() => setConfirmDeleteHookId(null)}
                    onConfirm={() => {
                      setConfirmDeleteHookId(null);
                      onDelete(h);
                    }}
                    title="确认删除伏笔？"
                    description={
                      <span>
                        将彻底移除伏笔记录 <span className="font-semibold text-zinc-800 dark:text-zinc-200">【{h.title}】</span> 及已投喂线索。
                      </span>
                    }
                    placement="top-end"
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

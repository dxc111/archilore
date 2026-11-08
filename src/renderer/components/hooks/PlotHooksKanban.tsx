// ============================================================================
// Archilore — 线索看板 (PlotHooksKanban.tsx)
// 埋下 -> 记推进 -> 回收；隔多少章都不判为失败
// ============================================================================

import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  Plus,
  Search,
  Trash2,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { useHookStore } from '../../stores/hook.store';
import { usePacingStore } from '../../stores/pacing.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { Button, Dialog, Field, IconButton, Tag } from '../ui';
import type { TagProps } from '../ui';
import type {
  PlotHook,
  HookCategory,
  HookImportance,
  OutlineNode,
} from '@shared/types/index.js';

type TagTone = NonNullable<TagProps['tone']>;

const CATEGORY_MAP: Record<HookCategory, { label: string; tone: TagTone }> = {
  main_mystery: { label: '主线谜团', tone: 'story' },
  character_secret: { label: '人物秘密', tone: 'character' },
  chekhov_gun: { label: '关键道具', tone: 'warning' },
  countdown: { label: '约定与期限', tone: 'danger' },
  world_lore: { label: '设定来历', tone: 'world' },
};

const IMPORTANCE_MAP: Record<HookImportance, { label: string; tone: TagTone }> = {
  vital: { label: '主线', tone: 'danger' },
  major: { label: '支线', tone: 'accent' },
  minor: { label: '小呼应', tone: 'neutral' },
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

  // 提交回收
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

  const openBreadcrumb = (h: PlotHook) => {
    setActiveHookForAction(h);
    setBreadcrumbNodeId(activeNodeId || '');
    setIsBreadcrumbModalOpen(true);
  };
  const openResolve = (h: PlotHook) => {
    setActiveHookForAction(h);
    setResolveNodeId(activeNodeId || '');
    setIsResolveModalOpen(true);
  };
  const removeHook = (h: PlotHook) => currentProject && deleteHook(h.id, currentProject.id);
  const jumpToNode = (nid: string) => {
    setActiveNodeId(nid);
    setIsKanbanOpen(false);
  };

  return (
    <>
      <Dialog
        open
        onClose={() => setIsKanbanOpen(false)}
        size="full"
        padded={false}
        className="overscroll-contain"
        title="线索"
        description="记下每条线索埋在哪章、推进到哪里、在哪章回收。"
        headerExtra={
          <div className="mr-2 flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setIsKanbanOpen(false);
                if (currentProject) {
                  usePacingStore.getState().analyzeProject(currentProject.id);
                }
                usePacingStore.getState().setIsPacingModalOpen(true);
              }}
            >
              <TrendingUp />
              <span>节奏分析</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setNewPlantedNodeId(activeNodeId || '');
                setIsCreateModalOpen(true);
              }}
            >
              <Plus />
              <span>埋下线索</span>
            </Button>
          </div>
        }
      >
        {/* 筛选与搜索工具条 */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-8 pb-5 pt-6">
          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--label-tertiary)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索名称或内容…"
                className="ui-input ui-input--sm pl-8"
              />
            </div>

            {/* 分类筛选 */}
            <select
              value={activeCategoryFilter}
              onChange={(e) => setActiveCategoryFilter(e.target.value as HookCategory | 'all')}
              className="ui-select ui-select--sm w-auto"
            >
              <option value="all">全部类型</option>
              <option value="main_mystery">主线谜团</option>
              <option value="character_secret">人物秘密</option>
              <option value="chekhov_gun">关键道具</option>
              <option value="countdown">约定与期限</option>
              <option value="world_lore">设定来历</option>
            </select>

            {/* 重要度筛选 */}
            <select
              value={activeImportanceFilter}
              onChange={(e) => setActiveImportanceFilter(e.target.value as HookImportance | 'all')}
              className="ui-select ui-select--sm w-auto"
            >
              <option value="all">全部轻重</option>
              <option value="vital">主线</option>
              <option value="major">支线</option>
              <option value="minor">小呼应</option>
            </select>
          </div>

          {/* 状态统计 */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] tabular-nums text-[var(--label-tertiary)]">
            <span className="flex items-center gap-1.5">
              <span>共 <b className="font-semibold text-[var(--label-secondary)]">{hooks.length}</b> 条</span>
              <span aria-hidden="true">·</span>
              <span>已埋下 <b className="font-medium text-[var(--label-secondary)]">{plantedCol.length}</b></span>
              <span aria-hidden="true">·</span>
              <span>推进中 <b className="font-medium text-[var(--label-secondary)]">{hintedCol.length}</b></span>
              <span aria-hidden="true">·</span>
              <span>已回收 <b className="font-medium text-[var(--label-secondary)]">{resolvedCol.length}</b></span>
              {overdueCol.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--warning-ink)]">
                    尚未回收 {overdueCol.length}
                  </span>
                </>
              )}
            </span>
            <span>当前章节：<b className="font-medium text-[var(--label-secondary)]">{allNodes.find((n) => n.id === activeNodeId)?.title || '未选择'}</b></span>
          </div>
        </div>

        {/* 四列看板主体 */}
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-4 overflow-x-auto px-8 pb-8">
          {/* 第 1 列：已埋下 */}
          <KanbanColumn
            title="已埋下"
            count={plantedCol.length}
            dotClass="bg-[var(--story-ink)]"
            emptyHint="还没有线索。点右上角「埋下线索」记下一条。"
            hooks={plantedCol}
            onAddBreadcrumb={openBreadcrumb}
            onResolve={openResolve}
            onDelete={removeHook}
            onJumpNode={jumpToNode}
          />

          {/* 第 2 列：推进中 */}
          <KanbanColumn
            title="推进中"
            count={hintedCol.length}
            dotClass="bg-accent"
            emptyHint="记过推进的线索会移到这里。"
            hooks={hintedCol}
            onAddBreadcrumb={openBreadcrumb}
            onResolve={openResolve}
            onDelete={removeHook}
            onJumpNode={jumpToNode}
          />

          {/* 第 3 列：尚未回收 */}
          <KanbanColumn
            title="尚未回收"
            count={overdueCol.length}
            dotClass="bg-[var(--warning)]"
            emptyHint="隔多少章都不会把线索判为失败，没回收的留在前两列。"
            isWarningCol
            hooks={overdueCol}
            onAddBreadcrumb={openBreadcrumb}
            onResolve={openResolve}
            onDelete={removeHook}
            onJumpNode={jumpToNode}
          />

          {/* 第 4 列：已回收 */}
          <KanbanColumn
            title="已回收"
            count={resolvedCol.length}
            dotClass="bg-[var(--success)]"
            emptyHint="回收过的线索会移到这里。"
            isResolvedCol
            hooks={resolvedCol}
            onAddBreadcrumb={() => {}}
            onResolve={() => {}}
            onDelete={removeHook}
            onJumpNode={jumpToNode}
          />
        </div>
      </Dialog>

      {/* 弹窗 1：埋下线索 */}
      <Dialog
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        layer="top"
        size="md"
        title="埋下线索"
        ariaLabel="埋下线索"
        footer={<>
          <Button variant="ghost" onClick={() => setIsCreateModalOpen(false)}>取消</Button>
          <Button type="submit" form="hook-create-form" variant="primary">保存</Button>
        </>}
      >
        <form id="hook-create-form" onSubmit={handleCreateSubmit} className="space-y-5">
          <Field label="名称" htmlFor="hook-create-title">
            <input
              id="hook-create-title"
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="如：拍卖会上那只缺了一耳的铜鼎"
              className="ui-input"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="类型" htmlFor="hook-create-category">
              <select
                id="hook-create-category"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as HookCategory)}
                className="ui-select"
              >
                <option value="main_mystery">主线谜团</option>
                <option value="character_secret">人物秘密</option>
                <option value="chekhov_gun">关键道具</option>
                <option value="countdown">约定与期限</option>
                <option value="world_lore">设定来历</option>
              </select>
            </Field>

            <Field label="轻重" htmlFor="hook-create-importance">
              <select
                id="hook-create-importance"
                value={newImportance}
                onChange={(e) => setNewImportance(e.target.value as HookImportance)}
                className="ui-select"
              >
                <option value="vital">主线：必须回收</option>
                <option value="major">支线：影响一卷</option>
                <option value="minor">小呼应</option>
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="埋在哪一章" htmlFor="hook-create-planted">
              <select
                id="hook-create-planted"
                value={newPlantedNodeId}
                onChange={(e) => setNewPlantedNodeId(e.target.value)}
                className="ui-select truncate"
              >
                <option value="">当前章节</option>
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="计划回收的章节" htmlFor="hook-create-expected">
              <select
                id="hook-create-expected"
                value={newExpectedNodeId}
                onChange={(e) => setNewExpectedNodeId(e.target.value)}
                className="ui-select truncate"
              >
                <option value="">暂不确定</option>
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="内容" htmlFor="hook-create-content" optional="可选">
            <textarea
              id="hook-create-content"
              rows={3}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="如：鼎内刻着旧雷纹，打算在第三卷渡劫时用上。"
              className="ui-textarea"
            />
          </Field>
        </form>
      </Dialog>

      {/* 弹窗 2：记一次推进 */}
      <Dialog
        open={isBreadcrumbModalOpen && activeHookForAction !== null}
        onClose={() => setIsBreadcrumbModalOpen(false)}
        layer="top"
        size="md"
        title="记一次推进"
        description={`记下「${activeHookForAction?.title ?? ''}」在哪一章有了新进展。`}
        footer={<>
          <Button variant="ghost" onClick={() => setIsBreadcrumbModalOpen(false)}>取消</Button>
          <Button type="submit" form="hook-breadcrumb-form" variant="primary">保存</Button>
        </>}
      >
        <form id="hook-breadcrumb-form" onSubmit={handleAddBreadcrumbSubmit} className="space-y-5">
          <Field label="章节" htmlFor="hook-breadcrumb-node">
            <select
              id="hook-breadcrumb-node"
              value={breadcrumbNodeId}
              onChange={(e) => setBreadcrumbNodeId(e.target.value)}
              className="ui-select"
            >
              {allNodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title}
                </option>
              ))}
            </select>
          </Field>

          <Field label="进展" htmlFor="hook-breadcrumb-note">
            <textarea
              id="hook-breadcrumb-note"
              rows={3}
              required
              value={breadcrumbNote}
              onChange={(e) => setBreadcrumbNote(e.target.value)}
              placeholder="如：药王宗的古籍里提到这种雷纹，二长老听后神色有异。"
              className="ui-textarea"
            />
          </Field>
        </form>
      </Dialog>

      {/* 弹窗 3：回收线索 */}
      <Dialog
        open={isResolveModalOpen && activeHookForAction !== null}
        onClose={() => setIsResolveModalOpen(false)}
        layer="top"
        size="md"
        title="回收线索"
        ariaLabel="回收线索"
        description={`记下「${activeHookForAction?.title ?? ''}」在哪一章、怎样回收。`}
        footer={<>
          <Button variant="ghost" onClick={() => setIsResolveModalOpen(false)}>取消</Button>
          <Button type="submit" form="hook-resolve-form" variant="primary">标为已回收</Button>
        </>}
      >
        <form id="hook-resolve-form" onSubmit={handleResolveSubmit} className="space-y-5">
          <Field label="在哪一章回收" htmlFor="hook-resolve-node">
            <select
              id="hook-resolve-node"
              value={resolveNodeId}
              onChange={(e) => setResolveNodeId(e.target.value)}
              className="ui-select"
            >
              {allNodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title}
                </option>
              ))}
            </select>
          </Field>

          <Field label="怎样回收" htmlFor="hook-resolve-notes" optional="可选">
            <textarea
              id="hook-resolve-notes"
              rows={3}
              value={resolveNotes}
              onChange={(e) => setResolveNotes(e.target.value)}
              placeholder="如：渡劫时铜鼎替主角挡下雷劫，众人这才认出它的来历。"
              className="ui-textarea"
            />
          </Field>
        </form>
      </Dialog>
    </>
  );
};

// ============================================================================
// 单列看板组件
// ============================================================================

interface KanbanColumnProps {
  title: string;
  count: number;
  /** 列标题前小圆点的颜色类 */
  dotClass: string;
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
  dotClass,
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
    <div className="flex min-h-0 min-w-[220px] flex-col overflow-hidden rounded-lg bg-[var(--fill-quaternary)]">
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-4">
        <span className="flex items-center gap-2 text-[13px] font-semibold text-[var(--label)]">
          <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
          {title}
        </span>
        <Tag tone={isWarningCol && count > 0 ? 'warning' : 'neutral'} className="tabular-nums">
          {count}
        </Tag>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-3">
        {hooks.length === 0 ? (
          <p className="px-4 py-10 text-center text-[12px] leading-relaxed text-[var(--label-tertiary)]">
            {emptyHint}
          </p>
        ) : (
          hooks.map((h) => (
            <div key={h.id} className="ui-card relative">
              {isWarningCol && (
                <span aria-hidden="true" className="absolute bottom-4 left-0 top-4 w-[3px] rounded-full bg-[var(--warning)]" />
              )}

              {/* 卡片头部标签 */}
              <div className="mb-2 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 truncate">
                  <Tag tone={CATEGORY_MAP[h.category]?.tone ?? 'neutral'}>
                    {CATEGORY_MAP[h.category]?.label || h.category}
                  </Tag>
                  <Tag tone={IMPORTANCE_MAP[h.importance]?.tone ?? 'neutral'}>
                    {IMPORTANCE_MAP[h.importance]?.label || h.importance}
                  </Tag>
                </div>

                {/* 状态 */}
                {!isResolvedCol && h.status !== 'abandoned' && (
                  <span title="隔多少章都不判为失败" className="shrink-0">
                    <Tag>尚未回收</Tag>
                  </span>
                )}
              </div>

              {/* 标题 */}
              <h4 className="mb-1 text-[13px] font-semibold leading-snug text-[var(--label)]">
                {h.title}
              </h4>

              {/* 描述内容 */}
              {h.content && (
                <p className="mb-3 line-clamp-2 text-[12px] leading-relaxed text-[var(--label-secondary)]">
                  {h.content}
                </p>
              )}

              {/* 章节关联锚点 */}
              {(h.plantedNodeTitle || (h.expectedNodeTitle && !isResolvedCol) || h.resolvedNodeTitle) && (
                <div className="mb-3 space-y-1 rounded-md bg-[var(--fill-quaternary)] px-2.5 py-2 text-[11px] text-[var(--label-tertiary)]">
                  {h.plantedNodeTitle && (
                    <div
                      onClick={() => h.plantedNodeId && onJumpNode(h.plantedNodeId)}
                      className="flex cursor-pointer items-center justify-between truncate transition-colors hover:text-accent-ink"
                    >
                      <span className="truncate">埋在：{h.plantedNodeTitle}</span>
                      <ChevronRight className="h-3 w-3 shrink-0" />
                    </div>
                  )}
                  {h.expectedNodeTitle && !isResolvedCol && (
                    <div className="truncate">
                      计划回收：{h.expectedNodeTitle}
                    </div>
                  )}
                  {h.resolvedNodeTitle && (
                    <div
                      onClick={() => h.resolvedNodeId && onJumpNode(h.resolvedNodeId)}
                      className="flex cursor-pointer items-center justify-between truncate font-medium text-[var(--success-ink)]"
                    >
                      <span className="truncate">回收于：{h.resolvedNodeTitle}</span>
                      <ChevronRight className="h-3 w-3 shrink-0" />
                    </div>
                  )}
                </div>
              )}

              {/* 推进记录 */}
              {h.breadcrumbs && h.breadcrumbs.length > 0 && (
                <div className="mb-3">
                  <div className="mb-1.5 text-[11px] font-medium tabular-nums text-[var(--label-tertiary)]">
                    推进 {h.breadcrumbs.length} 次
                  </div>
                  <div className="space-y-1">
                    {h.breadcrumbs.slice(-2).map((b, i) => (
                      <div
                        key={i}
                        className="truncate rounded-sm bg-[var(--fill-quaternary)] px-2 py-1 text-[11px] text-[var(--label-secondary)]"
                        title={b.note}
                      >
                        {b.nodeTitle ? `${b.nodeTitle}：` : ''}
                        {b.note}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 回收说明 */}
              {h.resolutionNotes && (
                <div className="mb-3 rounded-md bg-[var(--success-soft)] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--success-ink)]">
                  <b>怎样回收：</b>{h.resolutionNotes}
                </div>
              )}

              {/* 卡片底栏操作按钮 */}
              <div className="-mx-1 -mb-1 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  {!isResolvedCol && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onAddBreadcrumb(h)}
                        title="记下这条线索在某一章的新进展"
                      >
                        <Plus />
                        <span>记推进</span>
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onResolve(h)}
                        title="记下在哪一章回收"
                      >
                        <CheckCircle2 />
                        <span>回收</span>
                      </Button>
                    </>
                  )}
                </div>

                <div className="relative">
                  <IconButton
                    label="删除线索"
                    size="sm"
                    tone="danger"
                    active={confirmDeleteHookId === h.id}
                    onClick={() => setConfirmDeleteHookId(confirmDeleteHookId === h.id ? null : h.id)}
                  >
                    <Trash2 />
                  </IconButton>

                  <ConfirmPopover
                    isOpen={confirmDeleteHookId === h.id}
                    onClose={() => setConfirmDeleteHookId(null)}
                    onConfirm={() => {
                      setConfirmDeleteHookId(null);
                      onDelete(h);
                    }}
                    title="删除这条线索？"
                    description={
                      <span>
                        <span className="font-semibold text-[var(--label)]">「{h.title}」</span>和它的推进记录会一起删除。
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

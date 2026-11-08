// ============================================================================
// Archilore — 回收站 (RecycleBinModal.tsx)
// 已删除的作品、分卷与章节：恢复、永久删除、清空
// ============================================================================

import React, { useState, useEffect } from 'react';
import { Trash2, RotateCcw, BookOpen, FileText } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { showError, showToast } from '../../stores/toast.store';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { Button, Dialog, EmptyState, IconButton, Tabs, Tag } from '../ui';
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

  // 作品恢复
  const handleRestoreProject = async (p: Project) => {
    try {
      await restoreProject(p.id);
      showToast(`已恢复《${p.name}》`, 'success');
      await loadTrash();
    } catch (err: unknown) {
      showError('恢复', err);
    }
  };

  // 作品永久删除
  const handleDestroyProject = async (p: Project) => {
    try {
      await destroyProject(p.id);
      showToast(`已永久删除《${p.name}》`, 'success');
      setDestroyConfirmId(null);
      await loadTrash();
    } catch (err: unknown) {
      showError('删除', err);
    }
  };

  // 章节/分卷恢复
  const handleRestoreNode = async (n: TrashedOutlineNode) => {
    try {
      await restoreNode(n.id, n.projectId);
      showToast(`已恢复「${n.title}」`, 'success');
      await loadTrash();
    } catch (err: unknown) {
      showError('恢复', err);
    }
  };

  // 章节/分卷永久删除
  const handleDestroyNode = async (n: TrashedOutlineNode) => {
    try {
      await destroyNode(n.id, n.projectId);
      showToast(`已永久删除「${n.title}」`, 'success');
      setDestroyConfirmId(null);
      await loadTrash();
    } catch (err: unknown) {
      showError('删除', err);
    }
  };

  // 清空当前分类
  const handleClearCurrentTrash = async () => {
    setIsClearConfirmOpen(false);
    try {
      if (activeTab === 'projects') {
        await clearTrashProjects();
        showToast('已清空回收站里的作品', 'success');
      } else {
        await clearTrashNodes();
        showToast('已清空回收站里的分卷与章节', 'success');
      }
      await loadTrash();
    } catch (err: unknown) {
      showError('清空回收站', err);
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
  const closeModal = () => setIsRecycleBinModalOpen(false);

  const renderDestroyConfirm = (label: string, onConfirm: () => void) => (
    <div className="flex items-center gap-1 rounded-md bg-[var(--danger-soft)] p-1">
      <span className="px-1.5 text-[11px] font-medium text-[var(--danger-ink)]">
        {label}
      </span>
      <Button size="sm" variant="danger" onClick={onConfirm}>
        删除
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setDestroyConfirmId(null)}>
        取消
      </Button>
    </div>
  );

  return (
    <Dialog
      open={isRecycleBinModalOpen}
      onClose={closeModal}
      size="lg"
      title="回收站"
      description="删除的作品和章节留在这里，可以恢复。"
      padded={false}
      headerExtra={
        currentTabCount > 0 && (
          <div className="relative">
            <Button variant="ghost-danger" size="sm"  onClick={() => setIsClearConfirmOpen(true)}>
              <Trash2 />
              <span>清空{activeTab === 'projects' ? '作品' : '章节'}</span>
            </Button>

            <ConfirmPopover
              isOpen={isClearConfirmOpen}
              onClose={() => setIsClearConfirmOpen(false)}
              onConfirm={handleClearCurrentTrash}
              title={`清空回收站里的${activeTab === 'projects' ? '作品' : '章节'}？`}
              description={`这些${activeTab === 'projects' ? '作品' : '分卷和章节'}的正文会从磁盘删除，无法恢复。`}
              confirmText="清空"
            />
          </div>
        )
      }
      footerAlign="between"
      footer={<>
        <span className="min-w-0 text-xs text-[var(--label-tertiary)]">
          {activeTab === 'projects'
            ? '恢复的作品回到书架，大纲和正文都在。'
            : '恢复章节时，已删除的所属分卷会一起恢复。'}
        </span>
        <Button variant="ghost" onClick={closeModal}>
          关闭
        </Button>
      </>}
    >
      {/* 分类标签页 */}
      <div className="shrink-0 px-8 pt-5">
        <Tabs
          label="回收站分类"
          value={activeTab}
          onChange={(id) => {
            setActiveTab(id);
            setDestroyConfirmId(null);
          }}
          items={[
            {
              id: 'projects',
              label: (
                <span className="flex items-center gap-1.5">
                  <span>作品</span>
                  <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">{trashedProjects.length}</span>
                </span>
              ),
            },
            {
              id: 'chapters',
              label: (
                <span className="flex items-center gap-1.5">
                  <span>章节与分卷</span>
                  <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">{trashedNodes.length}</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      {/* 列表区 */}
      <div className="ui-dialog-body space-y-2">
        {isLoading ? (
          <div className="py-16 text-center text-xs text-[var(--label-tertiary)]">
            正在读取…
          </div>
        ) : activeTab === 'projects' ? (
          /* 作品回收站列表 */
          trashedProjects.length === 0 ? (
            <EmptyState
              icon={<BookOpen />}
              title="没有删除的作品"
              description="从书架删除的作品会留在这里。"
            />
          ) : (
            trashedProjects.map((p) => {
              const isConfirming = destroyConfirmId === p.id;
              return (
                <div
                  key={p.id}
                  className="ui-card ui-card--flat flex items-center justify-between gap-4 !py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <h4 className="truncate text-[13px] font-semibold text-[var(--label)]">
                        {p.name}
                      </h4>
                      <Tag className="shrink-0">
                        {getGenreLabel(p.template)}
                      </Tag>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--label-tertiary)]">
                      <span>{getSeriesLabel(p.seriesId)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">删除于 {formatDeletedTime(p.deletedAt)}</span>
                    </div>
                  </div>

                  {/* 操作按钮区 */}
                  <div className="flex shrink-0 items-center gap-1">
                    {isConfirming ? (
                      renderDestroyConfirm('永久删除，无法恢复', () => handleDestroyProject(p))
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="!text-accent-ink"
                          onClick={() => handleRestoreProject(p)}
                          title="恢复到书架"
                        >
                          <RotateCcw />
                          <span>恢复</span>
                        </Button>
                        <IconButton
                          size="sm"
                          tone="danger"
                          label={`永久删除《${p.name}》`}
                          onClick={() => setDestroyConfirmId(p.id)}
                        >
                          <Trash2 />
                        </IconButton>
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
            <EmptyState
              icon={<FileText />}
              title="没有删除的章节"
              description="从大纲删除的分卷和章节会留在这里，正文一并保留。"
            />
          ) : (
            trashedNodes.map((n) => {
              const isConfirming = destroyConfirmId === n.id;
              const isVol = n.level === 'volume';
              return (
                <div
                  key={n.id}
                  className="ui-card ui-card--flat flex items-center justify-between gap-4 !py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <h4 className="truncate text-[13px] font-semibold text-[var(--label)]">
                        {n.title}
                      </h4>
                      <Tag className="shrink-0">
                        {isVol ? '分卷' : '章节'}
                      </Tag>
                      {!isVol && (
                        <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
                          {n.wordCount.toLocaleString('zh-CN')} 字
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-[var(--label-tertiary)]">
                      <span className="max-w-[140px] truncate">{n.projectName ? `《${n.projectName}》` : '未知作品'}</span>
                      {n.parentTitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="max-w-[120px] truncate">{n.parentTitle}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0 tabular-nums">删除于 {formatDeletedTime(n.deletedAt)}</span>
                    </div>
                  </div>

                  {/* 操作按钮区 */}
                  <div className="flex shrink-0 items-center gap-1">
                    {isConfirming ? (
                      renderDestroyConfirm('永久删除，无法恢复', () => handleDestroyNode(n))
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="!text-accent-ink"
                          onClick={() => handleRestoreNode(n)}
                          title="恢复到大纲"
                        >
                          <RotateCcw />
                          <span>恢复</span>
                        </Button>
                        <IconButton
                          size="sm"
                          tone="danger"
                          label={`永久删除「${n.title}」`}
                          onClick={() => setDestroyConfirmId(n.id)}
                        >
                          <Trash2 />
                        </IconButton>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )
        )}
      </div>
    </Dialog>
  );
};

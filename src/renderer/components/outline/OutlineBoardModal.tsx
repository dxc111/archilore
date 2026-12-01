// ============================================================================
// Archilore — 全书细纲总览 (OutlineBoardModal.tsx)
// 按分卷展开全书各章梗概、状态、视角、字数与目标进度，支持行内速改与点击直达正文。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ArrowUpRight, Check, Plus } from 'lucide-react';
import { useUIStore } from '../../stores/ui.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Dialog, Tag } from '../ui';
import type { OutlineNode } from '@shared/types/index.js';
import { subtreeWordCount } from '@shared/outline-words';

type OutlineNodeStatus = OutlineNode['status'];

interface Group {
  id: string;
  volume: OutlineNode | null;
  chapters: OutlineNode[];
}

const STATUS_LABELS: Record<OutlineNodeStatus, string> = {
  idea: '构想',
  outline: '有梗概',
  draft: '草稿',
  revised: '修改中',
  finalized: '已定稿',
};

interface ChapterRowProps {
  node: OutlineNode;
  projectId: string;
  characters: Array<{ id: string; name: string }>;
  onJump: (nodeId: string) => void;
}

const ChapterBoardCard: React.FC<ChapterRowProps> = ({ node, projectId, characters, onJump }) => {
  const updateNode = useOutlineStore((s) => s.updateNode);
  const [synopsis, setSynopsis] = useState(node.synopsis ?? '');
  const [status, setStatus] = useState<OutlineNodeStatus>(node.status ?? 'draft');
  const [povCharacterId, setPovCharacterId] = useState(node.povCharacterId ?? '');
  const [targetWords, setTargetWords] = useState(node.targetWords ? String(node.targetWords) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSynopsis(node.synopsis ?? '');
    setStatus(node.status ?? 'draft');
    setPovCharacterId(node.povCharacterId ?? '');
    setTargetWords(node.targetWords ? String(node.targetWords) : '');
  }, [node.id, node.synopsis, node.status, node.povCharacterId, node.targetWords]);

  const dirty =
    synopsis !== (node.synopsis ?? '') ||
    status !== (node.status ?? 'draft') ||
    povCharacterId !== (node.povCharacterId ?? '') ||
    targetWords !== (node.targetWords ? String(node.targetWords) : '');

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      await updateNode(node.id, {
        projectId,
        synopsis,
        status,
        povCharacterId: povCharacterId || null,
        targetWords: Number.parseInt(targetWords, 10) || 0,
      });
      showToast(`已保存「${node.title}」细纲`, 'success');
    } catch (error: unknown) {
      showError('保存细纲', error);
    } finally {
      setSaving(false);
    }
  };

  const wordCount = node.wordCount || 0;
  const parsedTarget = Number.parseInt(targetWords, 10) || 0;

  return (
    <div className="rounded-lg bg-[var(--content)] p-3.5 shadow-raised space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => onJump(node.id)}
          className="group flex items-center gap-1 text-left font-display text-[14px] font-semibold text-[var(--label)] hover:text-accent-ink cursor-pointer min-w-0"
        >
          <span className="truncate">{node.title}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-40 group-hover:opacity-100" />
        </button>
        <span className="text-[11px] text-[var(--label-tertiary)] tabular-nums shrink-0">
          {parsedTarget > 0 ? `${wordCount.toLocaleString()} / ${parsedTarget.toLocaleString()} 字` : `${wordCount.toLocaleString()} 字`}
        </span>
      </div>

      <textarea
        rows={2}
        aria-label={`${node.title} 梗概`}
        value={synopsis}
        onChange={(e) => setSynopsis(e.target.value)}
        placeholder="写下这一章的主线推进、伏笔或结尾钩子…"
        className="ui-textarea min-h-0 py-1.5 text-[12px] leading-relaxed"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label={`${node.title} 状态`}
            value={status}
            onChange={(e) => setStatus(e.target.value as OutlineNodeStatus)}
            className="ui-select ui-select--sm w-auto min-h-[26px] py-0.5 text-[11.5px]"
          >
            {(Object.keys(STATUS_LABELS) as OutlineNodeStatus[]).map((key) => (
              <option key={key} value={key}>
                {STATUS_LABELS[key]}
              </option>
            ))}
          </select>

          {characters.length > 0 && (
            <select
              aria-label={`${node.title} 视角人物`}
              value={povCharacterId}
              onChange={(e) => setPovCharacterId(e.target.value)}
              className="ui-select ui-select--sm w-auto min-h-[26px] py-0.5 text-[11.5px]"
            >
              <option value="">按本书人称</option>
              {characters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          )}

          <input
            inputMode="numeric"
            aria-label={`${node.title} 目标字数`}
            value={targetWords}
            onChange={(e) => setTargetWords(e.target.value)}
            placeholder="目标字数"
            className="ui-input ui-input--sm w-24 min-h-[26px] py-0.5 text-[11.5px] tabular-nums"
          />
        </div>

        {dirty && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={() => void save()}
          >
            <Check />
            <span>{saving ? '保存中…' : '保存'}</span>
          </Button>
        )}
      </div>
    </div>
  );
};

export const OutlineBoardModal: React.FC = () => {
  const isOpen = useUIStore((s) => s.isOutlineBoardOpen);
  const setOpen = useUIStore((s) => s.setIsOutlineBoardOpen);
  const currentProject = useProjectStore((s) => s.currentProject);
  const characters = useProjectStore((s) => s.characters);
  const { roots, setActiveNodeId, createNode } = useOutlineStore();

  const [statusFilter, setStatusFilter] = useState<'all' | OutlineNodeStatus>('all');

  const groups = useMemo<Group[]>(() => {
    const out: Group[] = [];
    const loose: OutlineNode[] = [];

    const collectChildren = (node: OutlineNode): OutlineNode[] => {
      const list: OutlineNode[] = [];
      for (const child of node.children ?? []) {
        if (child.level === 'volume' || child.level === 'part') {
          list.push(...collectChildren(child));
        } else {
          list.push(child);
        }
      }
      return list;
    };

    for (const root of roots) {
      if (root.level === 'volume' || root.level === 'part') {
        out.push({ id: root.id, volume: root, chapters: collectChildren(root) });
      } else {
        loose.push(root);
      }
    }
    if (loose.length > 0) {
      out.push({ id: '__root__', volume: null, chapters: loose });
    }
    return out;
  }, [roots]);

  if (!isOpen || !currentProject) return null;

  const handleJump = (nodeId: string) => {
    setActiveNodeId(nodeId);
    setOpen(false);
  };

  const handleAddChapter = async (parentId: string | null) => {
    const title = `第 ${groups.reduce((s, g) => s + g.chapters.length, 0) + 1} 章`;
    await createNode(currentProject.id, title, parentId, 'chapter');
  };

  const totalChapters = groups.reduce((sum, g) => sum + g.chapters.length, 0);
  const totalWords = roots.reduce((sum, node) => sum + subtreeWordCount(node), 0);

  return (
    <Dialog
      open={isOpen}
      onClose={() => setOpen(false)}
      size="xl"
      padded={false}
      className="h-[86vh] select-none overscroll-contain"
      title="细纲总览"
      description={`《${currentProject.name}》共 ${totalChapters} 章 · ${totalWords.toLocaleString()} 字。可逐章修订梗概与进度，点章节名直接进入正文。`}
      headerExtra={
        <div className="flex items-center gap-1">
          {(['all', 'idea', 'outline', 'draft', 'revised', 'finalized'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`h-7 px-2.5 rounded-sm text-[12px] transition cursor-pointer ${
                statusFilter === key
                  ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                  : 'text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]'
              }`}
            >
              {key === 'all' ? '全部' : STATUS_LABELS[key]}
            </button>
          ))}
        </div>
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6 space-y-6">
        {groups.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <BookOpen className="w-8 h-8 mx-auto text-[var(--label-tertiary)]" />
            <p className="text-[13px] text-[var(--label-tertiary)]">还没有章节。</p>
            <Button variant="primary" size="sm" onClick={() => void handleAddChapter(null)}>
              <Plus />
              <span>新建第一章</span>
            </Button>
          </div>
        ) : (
          groups.map((group) => {
            const visibleChapters =
              statusFilter === 'all'
                ? group.chapters
                : group.chapters.filter((ch) => (ch.status ?? 'draft') === statusFilter);
            const volWords = group.volume
              ? subtreeWordCount(group.volume)
              : group.chapters.reduce((s, c) => s + (c.wordCount || 0), 0);

            return (
              <section key={group.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--separator)] pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-display text-[15px] font-semibold text-[var(--label)] truncate">
                      {group.volume ? group.volume.title : '独立章节'}
                    </h3>
                    <Tag className="tabular-nums shrink-0">
                      {visibleChapters.length} 章 · {volWords.toLocaleString()} 字
                    </Tag>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleAddChapter(group.volume ? group.volume.id : null)}
                  >
                    <Plus />
                    <span>新增章节</span>
                  </Button>
                </div>

                {visibleChapters.length === 0 ? (
                  <p className="text-[12px] text-[var(--label-tertiary)] py-2">
                    当前筛选下此卷没有章节。
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {visibleChapters.map((ch) => (
                      <ChapterBoardCard
                        key={ch.id}
                        node={ch}
                        projectId={currentProject.id}
                        characters={characters}
                        onJump={handleJump}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>
    </Dialog>
  );
};

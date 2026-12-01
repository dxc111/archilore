// ============================================================================
// Archilore — 随章状态时间线 (LoreStateTimeline.tsx)
// 按阅读顺序展示某人物或设定条目从哪一章起发生的变化，支持作者查看与手动增删。
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Clock } from 'lucide-react';
import { useOutlineStore } from '../../stores/outline.store';
import { showError, showToast } from '../../stores/toast.store';
import { ConfirmPopover } from './ConfirmPopover';
import { Button, IconButton, Tag } from '../ui';
import type { LoreState, OutlineNode, StateSubjectKind } from '@shared/types/index.js';

interface LoreStateTimelineProps {
  projectId: string;
  subjectKind: StateSubjectKind;
  subjectId: string;
  compact?: boolean;
}

const ASPECT_SUGGESTIONS: Record<StateSubjectKind, string[]> = {
  character: ['所在', '伤病', '境界', '持有', '身份', '已知', '目标'],
  entry: ['持有者', '状态', '据点', '首领'],
  location: ['状态', '控制势力', '异常'],
  relationship: ['关系变化'],
};

function flattenProseNodes(roots: OutlineNode[]): OutlineNode[] {
  const result: OutlineNode[] = [];
  const walk = (nodes: OutlineNode[]) => {
    for (const node of nodes) {
      if (node.level !== 'volume' && node.level !== 'part') {
        result.push(node);
      }
      if (node.children && node.children.length > 0) {
        walk(node.children);
      }
    }
  };
  walk(roots);
  return result;
}

export const LoreStateTimeline: React.FC<LoreStateTimelineProps> = ({
  projectId,
  subjectKind,
  subjectId,
  compact = false,
}) => {
  const roots = useOutlineStore((state) => state.roots);
  const activeNodeId = useOutlineStore((state) => state.activeNodeId);
  const chapters = useMemo(() => flattenProseNodes(roots), [roots]);

  const [states, setStates] = useState<LoreState[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const defaultNodeId =
    chapters.find((c) => c.id === activeNodeId)?.id ?? chapters[0]?.id ?? '';
  const [nodeId, setNodeId] = useState(defaultNodeId);
  const [aspect, setAspect] = useState('');
  const [value, setValue] = useState('');

  useEffect(() => {
    if (!nodeId && defaultNodeId) setNodeId(defaultNodeId);
  }, [defaultNodeId, nodeId]);

  const reload = useCallback(async () => {
    if (!projectId || !subjectId) return;
    setLoading(true);
    try {
      const list = await window.api.states.list(projectId, subjectKind, subjectId);
      setStates(list);
    } catch (error: unknown) {
      showError('读取状态记录', error);
    } finally {
      setLoading(false);
    }
  }, [projectId, subjectKind, subjectId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleAdd = async () => {
    if (!nodeId || !aspect.trim() || !value.trim()) return;
    setSaving(true);
    try {
      await window.api.states.add(projectId, {
        subjectKind,
        subjectId,
        nodeId,
        aspect: aspect.trim(),
        value: value.trim(),
      });
      setAspect('');
      setValue('');
      setAdding(false);
      await reload();
      showToast('已记下一条状态变化', 'success');
    } catch (error: unknown) {
      showError('保存状态', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(null);
    try {
      await window.api.states.delete(id);
      setStates((prev) => prev.filter((item) => item.id !== id));
    } catch (error: unknown) {
      showError('删除状态', error);
    }
  };

  const suggestions = ASPECT_SUGGESTIONS[subjectKind] ?? [];

  return (
    <div className={compact ? 'space-y-2.5 pt-2 border-t border-[var(--separator)]' : 'space-y-4'}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[12.5px] font-semibold text-[var(--label)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[var(--label-tertiary)]" />
            <span>随章状态变化</span>
            {states.length > 0 && (
              <span className="text-[11px] font-normal text-[var(--label-tertiary)] tabular-nums">
                {states.length}
              </span>
            )}
          </span>
          {!compact && (
            <p className="text-[12px] text-[var(--label-tertiary)] mt-0.5">
              记下从某一章起的位置、伤势、持有物或已知信息。伴写和核对会自动按章节顺序取「截至本章」的最新状态。
            </p>
          )}
        </div>
        {chapters.length > 0 && (
          <Button
            type="button"
            variant={adding ? 'ghost' : 'tinted'}
            size="sm"
            className="shrink-0"
            onClick={() => setAdding(!adding)}
          >
            <Plus />
            <span>{adding ? '收起' : '记一条变化'}</span>
          </Button>
        )}
      </div>

      {adding && (
        <div className="rounded-lg bg-[var(--fill-quaternary)] p-3 space-y-2.5 text-[12px]">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="ui-field gap-1">
              <span className="text-[11px] text-[var(--label-secondary)]">从哪一章起</span>
              <select
                aria-label="起效章节"
                value={nodeId}
                onChange={(e) => setNodeId(e.target.value)}
                className="ui-select ui-select--sm"
              >
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="ui-field gap-1">
              <span className="text-[11px] text-[var(--label-secondary)]">哪一方面</span>
              <input
                aria-label="状态方面"
                value={aspect}
                onChange={(e) => setAspect(e.target.value)}
                placeholder="如：所在、伤病、持有"
                className="ui-input ui-input--sm"
              />
            </label>
          </div>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setAspect(item)}
                  className={`rounded-sm px-2 py-0.5 text-[11px] transition cursor-pointer ${
                    aspect === item
                      ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                      : 'bg-[var(--surface)] text-[var(--label-tertiary)] hover:text-[var(--label)]'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          )}
          <label className="ui-field gap-1">
            <span className="text-[11px] text-[var(--label-secondary)]">变成什么</span>
            <input
              aria-label="状态值"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAdd();
                }
              }}
              placeholder="如：云州城南；左臂未愈；得知师父之死另有隐情"
              className="ui-input ui-input--sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
              取消
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={saving || !nodeId || !aspect.trim() || !value.trim()}
              onClick={() => void handleAdd()}
            >
              {saving ? '正在保存…' : '保存状态'}
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-[12px] text-[var(--label-tertiary)] py-2">正在读取状态记录…</p>
      ) : states.length === 0 ? (
        <p className="rounded-md bg-[var(--fill-quaternary)] px-3 py-3 text-[12px] text-[var(--label-tertiary)]">
          {chapters.length === 0
            ? '先新建章节后，再按章节记录状态变化。'
            : '还没有状态变化记录。章节定稿整理或手动添加后会按章节顺序排在这里。'}
        </p>
      ) : (
        <div className="space-y-1.5">
          {states.map((row) => (
            <div
              key={row.id}
              className="group relative flex items-start justify-between gap-2 rounded-md bg-[var(--fill-quaternary)] px-3 py-2 text-[12px]"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-[var(--label)]">{row.nodeTitle}</span>
                  <span className="text-[var(--label-tertiary)]">·</span>
                  <span className="font-medium text-accent-ink">{row.aspect}</span>
                  <Tag className="text-[10px]">
                    {row.source === 'proposal' ? '整理采纳' : '作者记录'}
                  </Tag>
                </div>
                <p className="text-[var(--label-secondary)] leading-relaxed break-words">
                  {row.value}
                </p>
              </div>
              <div className="relative shrink-0">
                <IconButton
                  label="删除这条状态"
                  size="sm"
                  tone="danger"
                  onClick={() => setDeletingId(row.id)}
                  className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <Trash2 />
                </IconButton>
                <ConfirmPopover
                  isOpen={deletingId === row.id}
                  onClose={() => setDeletingId(null)}
                  onConfirm={() => void handleDelete(row.id)}
                  title="删除这条状态？"
                  description={`「${row.nodeTitle} · ${row.aspect}」将从时间线移除。`}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

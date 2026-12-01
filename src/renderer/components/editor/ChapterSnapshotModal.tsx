// ============================================================================
// Archilore — 章节历史版本与对照恢复 (ChapterSnapshotModal.tsx)
// 支持手动留档、查看定稿/替换/润色前的自动留档、行级对照与一键安全恢复。
// ============================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Plus, RotateCcw, Trash2, Loader2 } from 'lucide-react';
import { useUIStore } from '../../stores/ui.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { showError, showToast } from '../../stores/toast.store';
import { computeLineDiff } from '@shared/manuscript-rules';
import { Button, Dialog, IconButton, Notice, Tag } from '../ui';
import { ConfirmPopover } from '../common/ConfirmPopover';
import type { ChapterSnapshotDetail, ChapterSnapshotMeta, SnapshotReason } from '@shared/types/index.js';

const REASON_LABELS: Record<SnapshotReason, string> = {
  manual: '手动留档',
  finalize: '定稿前',
  rewrite: '润色前',
  replace: '替换前',
  restore: '恢复前备份',
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function tiptapNodeToLines(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as { text?: unknown; content?: unknown };
  if (typeof record.text === 'string') return record.text;
  if (Array.isArray(record.content)) {
    return record.content.map(tiptapNodeToLines).join('');
  }
  return '';
}

function htmlOrJsonToLines(content: unknown): string {
  if (!content) return '';
  if (typeof content === 'object') {
    const record = content as { content?: unknown };
    if (Array.isArray(record.content)) {
      return record.content.map(tiptapNodeToLines).join('\n').trim();
    }
    return '';
  }
  if (typeof content !== 'string') return '';
  const trimmed = content.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return htmlOrJsonToLines(parsed);
    } catch {
      // fall through
    }
  }
  return content
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export const ChapterSnapshotModal: React.FC = () => {
  const isOpen = useUIStore((s) => s.isChapterSnapshotOpen);
  const setOpen = useUIStore((s) => s.setIsChapterSnapshotOpen);
  const currentProject = useProjectStore((s) => s.currentProject);
  const activeNode = useOutlineStore((s) => s.activeNode);
  const loadOutline = useOutlineStore((s) => s.loadOutline);

  const [items, setItems] = useState<ChapterSnapshotMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ChapterSnapshotDetail | null>(null);
  const [currentText, setCurrentText] = useState('');
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!currentProject || !activeNode) return;
    setLoading(true);
    try {
      const editor = useEditorStore.getState();
      await (editor.flushEditor?.() ?? editor.flushPendingSaves());
      const [snaps, blocks] = await Promise.all([
        window.api.snapshots.list(currentProject.id, activeNode.id),
        window.api.content.loadBlocks(currentProject.id, activeNode.id),
      ]);
      setItems(snaps);
      setCurrentText(blocks.map((b) => htmlOrJsonToLines(b.content)).filter(Boolean).join('\n'));
      setSelectedId((prev) =>
        prev && snaps.some((s) => s.id === prev) ? prev : snaps[0]?.id ?? null
      );
    } catch (error: unknown) {
      showError('读取历史版本', error);
    } finally {
      setLoading(false);
    }
  }, [currentProject?.id, activeNode?.id]);

  useEffect(() => {
    if (isOpen && activeNode) {
      setConfirmRestore(false);
      void loadList();
    }
  }, [isOpen, activeNode?.id, loadList]);

  useEffect(() => {
    if (!isOpen || !currentProject || !selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    setConfirmRestore(false);
    void window.api.snapshots
      .get(currentProject.id, selectedId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((error: unknown) => {
        if (!cancelled) showError('读取版本正文', error);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentProject?.id, selectedId]);

  const diffLines = useMemo(() => {
    if (!detail) return [];
    return computeLineDiff(detail.prose, currentText);
  }, [detail, currentText]);

  const handleCreateManual = async () => {
    if (!currentProject || !activeNode) return;
    setCreating(true);
    try {
      const editor = useEditorStore.getState();
      await (editor.flushEditor?.() ?? editor.flushPendingSaves());
      const created = await window.api.snapshots.create(
        currentProject.id,
        activeNode.id,
        'manual',
        noteInput.trim() || undefined
      );
      setNoteInput('');
      await loadList();
      if (created) setSelectedId(created.id);
      showToast('已留存当前版本', 'success');
    } catch (error: unknown) {
      showError('留存版本', error);
    } finally {
      setCreating(false);
    }
  };

  const handleRestore = async () => {
    if (!currentProject || !activeNode || !detail) return;
    setRestoring(true);
    try {
      const editor = useEditorStore.getState();
      await (editor.flushEditor?.() ?? editor.flushPendingSaves());
      await window.api.snapshots.restore(currentProject.id, activeNode.id, detail.id);
      await loadOutline(currentProject.id);
      useEditorStore.getState().requestReload();
      setConfirmRestore(false);
      showToast('已恢复所选版本，恢复前正文已自动备份', 'success');
      setOpen(false);
    } catch (error: unknown) {
      showError('恢复版本', error);
    } finally {
      setRestoring(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(null);
    try {
      await window.api.snapshots.delete(id);
      await loadList();
    } catch (error: unknown) {
      showError('删除版本', error);
    }
  };

  if (!isOpen || !currentProject || !activeNode) return null;

  return (
    <Dialog
      open={isOpen}
      onClose={() => !restoring && setOpen(false)}
      size="xl"
      padded={false}
      className="h-[84vh] select-none overscroll-contain"
      title={`历史版本 · ${activeNode.title}`}
      description="定稿、批量替换与润色前会自动留档。恢复任意版本前，系统也会先备份当前正文。"
    >
      <div className="shrink-0 flex items-center gap-2 border-b border-[var(--separator)] px-8 py-3.5">
        <input
          type="text"
          aria-label="留档备注"
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleCreateManual()}
          placeholder="可选：为当前正文写一句备注，如「大改结尾前」"
          className="ui-input ui-input--sm flex-1"
        />
        <Button
          variant="primary"
          size="sm"
          disabled={creating}
          onClick={() => void handleCreateManual()}
        >
          {creating ? <Loader2 className="animate-spin" /> : <Plus />}
          <span>留存当前版本</span>
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_1fr]">
        {/* 左侧版本列表 */}
        <div className="overflow-y-auto border-r border-[var(--separator)] p-4 space-y-1.5">
          {loading ? (
            <div className="flex items-center gap-2 py-8 justify-center text-[12px] text-[var(--label-tertiary)]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在读取…</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center space-y-2 text-[12px] text-[var(--label-tertiary)]">
              <History className="h-6 w-6 mx-auto opacity-50" />
              <p>这一章还没有历史版本。</p>
              <p>点上方「留存当前版本」，或在定稿、润色时自动保存。</p>
            </div>
          ) : (
            items.map((item) => {
              const selected = item.id === selectedId;
              return (
                <div
                  key={item.id}
                  className={`group relative flex items-start justify-between gap-2 rounded-lg p-2.5 transition ${
                    selected
                      ? 'bg-[var(--accent-soft)] text-[var(--label)]'
                      : 'hover:bg-[var(--fill-quaternary)] text-[var(--label-secondary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className="flex-1 min-w-0 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <Tag className="text-[10px]">
                        {REASON_LABELS[item.reason] ?? item.reason}
                      </Tag>
                      <span className="text-[11px] text-[var(--label-tertiary)] tabular-nums">
                        {item.wordCount.toLocaleString()} 字
                      </span>
                    </div>
                    <p className="text-[12px] font-medium truncate">
                      {item.label || formatTime(item.createdAt)}
                    </p>
                    {item.label && (
                      <p className="text-[11px] text-[var(--label-tertiary)] tabular-nums">
                        {formatTime(item.createdAt)}
                      </p>
                    )}
                  </button>
                  <div className="relative shrink-0">
                    <IconButton
                      label="删除此版本"
                      size="sm"
                      tone="danger"
                      onClick={() => setDeletingId(item.id)}
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Trash2 />
                    </IconButton>
                    <ConfirmPopover
                      isOpen={deletingId === item.id}
                      onClose={() => setDeletingId(null)}
                      onConfirm={() => void handleDelete(item.id)}
                      title="删除这个历史版本？"
                      description="删除后无法找回此快照，当前正文不受影响。"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 右侧对照视图 */}
        <div className="flex min-h-0 flex-col overflow-hidden">
          {!detail ? (
            <div className="flex-1 flex items-center justify-center text-[13px] text-[var(--label-tertiary)]">
              {loadingDetail ? '正在加载版本内容…' : '从左侧选择一个版本查看对照。'}
            </div>
          ) : (
            <>
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--separator)] px-6 py-3">
                <div className="text-[12px] text-[var(--label-secondary)]">
                  <span>快照与当前正文的差异（红：快照旧段，绿：当前新增）</span>
                </div>
                {!confirmRestore ? (
                  <Button
                    variant="tinted"
                    size="sm"
                    onClick={() => setConfirmRestore(true)}
                  >
                    <RotateCcw />
                    <span>恢复此版本</span>
                  </Button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={restoring}
                      onClick={() => void handleRestore()}
                    >
                      {restoring ? <Loader2 className="animate-spin" /> : null}
                      <span>确认恢复</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={restoring}
                      onClick={() => setConfirmRestore(false)}
                    >
                      取消
                    </Button>
                  </div>
                )}
              </div>

              {confirmRestore && (
                <div className="px-6 pt-3">
                  <Notice tone="warning">
                    将用该快照覆盖当前章节正文；覆盖前系统会自动为当前正文留一份「恢复前备份」。
                  </Notice>
                </div>
              )}

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 font-display text-[13.5px] leading-relaxed space-y-1 select-text">
                {diffLines.map((line, index) => (
                  <div
                    key={index}
                    className={`rounded px-2.5 py-1 whitespace-pre-wrap break-words ${
                      line.kind === 'added'
                        ? 'bg-[var(--success-soft)] text-[var(--label)]'
                        : line.kind === 'removed'
                        ? 'bg-[var(--danger-soft)] text-[var(--label)] line-through opacity-85'
                        : 'text-[var(--label-secondary)]'
                    }`}
                  >
                    <span className="inline-block w-4 select-none font-mono text-[11px] opacity-60">
                      {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                    </span>
                    <span>{line.text || ' '}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
};

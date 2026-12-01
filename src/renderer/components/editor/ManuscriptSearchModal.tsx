// ============================================================================
// Archilore — 全书正文搜索与可控批量替换 (ManuscriptSearchModal.tsx)
// 基于 Rust 正文段落索引（FTS5 + 两字直扫），替换前自动为受影响章节留档快照。
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Replace, ChevronRight, Loader2, CheckSquare, Square } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useUIStore } from '../../stores/ui.store';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Dialog, Notice, Tag } from '../ui';
import type { ManuscriptSearchHit, ManuscriptSearchResult } from '@shared/types/index.js';

function highlightSnippet(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const parts = text.split(query);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => (
    <React.Fragment key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <mark className="rounded-sm bg-[var(--accent-soft)] px-0.5 text-accent-ink font-medium">
          {query}
        </mark>
      )}
    </React.Fragment>
  ));
}

interface ChapterGroup {
  nodeId: string;
  nodeTitle: string;
  totalMatches: number;
  hits: ManuscriptSearchHit[];
}

export const ManuscriptSearchModal: React.FC = () => {
  const isOpen = useUIStore((s) => s.isManuscriptSearchOpen);
  const setOpen = useUIStore((s) => s.setIsManuscriptSearchOpen);
  const currentProject = useProjectStore((s) => s.currentProject);
  const { activeNodeId, setActiveNodeId, loadOutline } = useOutlineStore();

  const [query, setQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [result, setResult] = useState<ManuscriptSearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [confirmReplace, setConfirmReplace] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setConfirmReplace(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const groups = useMemo<ChapterGroup[]>(() => {
    if (!result) return [];
    const map = new Map<string, ChapterGroup>();
    for (const hit of result.hits) {
      const existing = map.get(hit.nodeId);
      if (existing) {
        existing.hits.push(hit);
        existing.totalMatches += hit.matchCount;
      } else {
        map.set(hit.nodeId, {
          nodeId: hit.nodeId,
          nodeTitle: hit.nodeTitle,
          totalMatches: hit.matchCount,
          hits: [hit],
        });
      }
    }
    return Array.from(map.values());
  }, [result]);

  const runSearch = async (term = query) => {
    if (!currentProject) return;
    const trimmed = term.trim();
    if (!trimmed) {
      setResult(null);
      setSelectedNodeIds(new Set());
      return;
    }
    setSearching(true);
    setConfirmReplace(false);
    try {
      const editor = useEditorStore.getState();
      await (editor.flushEditor?.() ?? editor.flushPendingSaves());
      const res = await window.api.manuscript.search(currentProject.id, trimmed, 300);
      setResult(res);
      setSelectedNodeIds(new Set(res.hits.map((h) => h.nodeId)));
    } catch (error: unknown) {
      showError('全书搜索', error);
    } finally {
      setSearching(false);
    }
  };

  // 防抖即时检索
  useEffect(() => {
    if (!isOpen || !currentProject) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResult(null);
      setSelectedNodeIds(new Set());
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(trimmed);
    }, 240);
    return () => clearTimeout(timer);
  }, [query, isOpen, currentProject?.id]);

  const toggleNode = (nodeId: string) => {
    setSelectedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleJump = (hit: ManuscriptSearchHit) => {
    setActiveNodeId(hit.nodeId);
    const snippet = hit.text.slice(0, 40);
    requestAnimationFrame(() => {
      useEditorStore.getState().requestFocusSnippet(query.trim() || snippet);
    });
    setOpen(false);
  };

  const handleReplace = async () => {
    if (!currentProject || !query.trim() || selectedNodeIds.size === 0) return;
    setReplacing(true);
    try {
      const editor = useEditorStore.getState();
      const saved = await (editor.flushEditor?.() ?? editor.flushPendingSaves());
      if (!saved) {
        showToast('当前章节尚未保存，请先重试保存后再替换', 'error');
        return;
      }
      const targetIds = Array.from(selectedNodeIds);
      const res = await window.api.manuscript.replace(
        currentProject.id,
        query.trim(),
        replaceText,
        targetIds
      );
      await loadOutline(currentProject.id);
      if (activeNodeId && res.chapters.some((c) => c.nodeId === activeNodeId)) {
        useEditorStore.getState().requestReload();
      }
      showToast(
        `已在 ${res.chaptersChanged} 章中替换 ${res.totalReplacements} 处（替换前已自动留档快照）`,
        'success'
      );
      setConfirmReplace(false);
      await runSearch(query.trim());
    } catch (error: unknown) {
      showError('全书替换', error);
    } finally {
      setReplacing(false);
    }
  };

  if (!isOpen || !currentProject) return null;

  const selectedMatchCount = groups
    .filter((g) => selectedNodeIds.has(g.nodeId))
    .reduce((sum, g) => sum + g.totalMatches, 0);

  return (
    <Dialog
      open={isOpen}
      onClose={() => !replacing && setOpen(false)}
      size="lg"
      padded={false}
      className="h-[80vh] select-none overscroll-contain"
      title="全书查找与替换"
      description={`在《${currentProject.name}》的全部章节里查找原文；替换前会为每一章自动留档快照。`}
      headerExtra={
        <Button
          variant={showReplace ? 'tinted' : 'ghost'}
          size="sm"
          onClick={() => {
            setShowReplace(!showReplace);
            setConfirmReplace(false);
          }}
        >
          <Replace />
          <span>{showReplace ? '收起替换' : '批量替换'}</span>
        </Button>
      }
    >
      <div className="shrink-0 space-y-3 border-b border-[var(--separator)] px-8 py-4">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--label-tertiary)]" />
            <input
              ref={inputRef}
              type="text"
              aria-label="查找全书正文"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
              placeholder="输入人名、道具、关键词，如：青霜剑、林霜…"
              className="ui-input pl-9"
            />
          </div>
          <Button onClick={() => void runSearch()} disabled={searching || !query.trim()}>
            {searching ? <Loader2 className="animate-spin" /> : <Search />}
            <span>查找</span>
          </Button>
        </div>

        {showReplace && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="替换为"
                value={replaceText}
                onChange={(e) => {
                  setReplaceText(e.target.value);
                  setConfirmReplace(false);
                }}
                placeholder="替换为（留空表示删除所查文字）"
                className="ui-input flex-1"
              />
              {!confirmReplace ? (
                <Button
                  variant="primary"
                  disabled={replacing || !query.trim() || selectedNodeIds.size === 0}
                  onClick={() => setConfirmReplace(true)}
                >
                  <span>替换所选（{selectedNodeIds.size} 章）</span>
                </Button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="danger"
                    disabled={replacing}
                    onClick={() => void handleReplace()}
                  >
                    {replacing ? <Loader2 className="animate-spin" /> : null}
                    <span>确认替换 {selectedMatchCount} 处</span>
                  </Button>
                  <Button variant="ghost" disabled={replacing} onClick={() => setConfirmReplace(false)}>
                    取消
                  </Button>
                </div>
              )}
            </div>
            {confirmReplace && (
              <Notice tone="warning">
                将在 {selectedNodeIds.size} 章中把「{query.trim()}」替换为「{replaceText || '（删除）'}」。受影响章节在写入前都会自动保存快照，可随时在「历史版本」恢复。
              </Notice>
            )}
          </div>
        )}

        {result && (
          <div className="flex items-center justify-between text-[12px] text-[var(--label-tertiary)]">
            <span className="tabular-nums">
              共找到 {groups.length} 章 · {result.totalMatches} 处匹配
              {result.truncated ? '（仅显示前 300 段）' : ''}
            </span>
            {showReplace && groups.length > 0 && (
              <button
                type="button"
                className="text-accent-ink hover:underline cursor-pointer"
                onClick={() =>
                  setSelectedNodeIds(
                    selectedNodeIds.size === groups.length
                      ? new Set()
                      : new Set(groups.map((g) => g.nodeId))
                  )
                }
              >
                {selectedNodeIds.size === groups.length ? '取消全选' : '全选章节'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-5 space-y-4">
        {!query.trim() ? (
          <p className="py-12 text-center text-[13px] text-[var(--label-tertiary)]">
            输入关键词即可检索全书正文，点击任意段落直达该章。快捷键 ⌘/Ctrl + Shift + F。
          </p>
        ) : searching && !result ? (
          <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-[var(--label-tertiary)]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>正在检索全书…</span>
          </div>
        ) : groups.length === 0 ? (
          <p className="py-12 text-center text-[13px] text-[var(--label-tertiary)]">
            全书没有找到「{query.trim()}」。
          </p>
        ) : (
          groups.map((group) => {
            const checked = selectedNodeIds.has(group.nodeId);
            return (
              <section
                key={group.nodeId}
                className="rounded-lg bg-[var(--fill-quaternary)] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {showReplace && (
                      <button
                        type="button"
                        aria-label={checked ? `取消选择${group.nodeTitle}` : `选择${group.nodeTitle}`}
                        onClick={() => toggleNode(group.nodeId)}
                        className="text-[var(--label-secondary)] hover:text-accent-ink cursor-pointer shrink-0"
                      >
                        {checked ? <CheckSquare className="h-4 w-4 text-accent-ink" /> : <Square className="h-4 w-4" />}
                      </button>
                    )}
                    <h3 className="font-display text-[14px] font-semibold text-[var(--label)] truncate">
                      {group.nodeTitle}
                    </h3>
                  </div>
                  <Tag className="tabular-nums shrink-0">{group.totalMatches} 处</Tag>
                </div>

                <div className="space-y-1.5">
                  {group.hits.map((hit) => (
                    <button
                      key={`${hit.nodeId}-${hit.ord}`}
                      type="button"
                      onClick={() => handleJump(hit)}
                      className="group flex w-full items-start justify-between gap-3 rounded-md bg-[var(--content)] px-3 py-2 text-left text-[12.5px] leading-relaxed text-[var(--label-secondary)] transition hover:bg-[var(--surface)] hover:text-[var(--label)] cursor-pointer"
                    >
                      <span className="line-clamp-3 flex-1 break-words select-text">
                        {highlightSnippet(hit.text, query.trim())}
                      </span>
                      <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--label-tertiary)] opacity-60 group-hover:opacity-100" />
                    </button>
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </Dialog>
  );
};

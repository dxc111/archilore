// ============================================================================
// Archilore — 只读对照分栏 (ReferencePane.tsx)
// 写本章时在旁侧对照前章正文或当前分卷细纲，不打断当前光标与保存流。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FileText, X, Loader2 } from 'lucide-react';
import { useOutlineStore } from '../../stores/outline.store';
import { useProjectStore } from '../../stores/project.store';
import { useUIStore } from '../../stores/ui.store';
import { IconButton } from '../ui';
import type { OutlineNode } from '@shared/types/index.js';

function flattenChapters(roots: OutlineNode[]): OutlineNode[] {
  const out: OutlineNode[] = [];
  const walk = (nodes: OutlineNode[]) => {
    for (const node of nodes) {
      if (node.level !== 'volume' && node.level !== 'part') out.push(node);
      if (node.children?.length) walk(node.children);
    }
  };
  walk(roots);
  return out;
}

function tiptapNodeText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const record = node as { text?: unknown; content?: unknown };
  if (typeof record.text === 'string') return record.text;
  if (Array.isArray(record.content)) {
    return record.content.map(tiptapNodeText).join('');
  }
  return '';
}

function contentToParagraphs(raw: unknown): string[] {
  if (!raw) return [];
  if (typeof raw === 'object') {
    const record = raw as { content?: unknown };
    if (Array.isArray(record.content)) {
      return record.content
        .map((block) => tiptapNodeText(block).trim())
        .filter(Boolean);
    }
    return [];
  }
  if (typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return contentToParagraphs(parsed);
    } catch {
      // fall through
    }
  }
  return raw
    .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export const ReferencePane: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const roots = useOutlineStore((s) => s.roots);
  const activeNodeId = useOutlineStore((s) => s.activeNodeId);
  const activeNode = useOutlineStore((s) => s.activeNode);
  const { referencePaneNodeId, setReferencePaneNodeId, setIsReferencePaneOpen } = useUIStore();

  const [mode, setMode] = useState<'chapter' | 'outline'>('chapter');
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const chapters = useMemo(() => flattenChapters(roots), [roots]);

  // 默认指向当前章节的上一章；若本章是第一章则指向第二章或当前卷细纲
  const selectedChapterId = useMemo(() => {
    if (referencePaneNodeId && chapters.some((c) => c.id === referencePaneNodeId)) {
      return referencePaneNodeId;
    }
    const idx = chapters.findIndex((c) => c.id === activeNodeId);
    if (idx > 0) return chapters[idx - 1].id;
    if (chapters.length > 1) return chapters[1].id;
    return chapters[0]?.id ?? null;
  }, [referencePaneNodeId, chapters, activeNodeId]);

  const selectedChapter = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId) ?? null,
    [chapters, selectedChapterId]
  );

  // 找到当前章节所属分卷（若无则展示全书卷章梗概）
  const currentVolume = useMemo(() => {
    if (!activeNode?.parentId) return null;
    return roots.find((r) => r.id === activeNode.parentId) ?? null;
  }, [roots, activeNode?.parentId]);

  useEffect(() => {
    if (mode !== 'chapter' || !currentProject || !selectedChapterId) {
      setParagraphs([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void window.api.content
      .loadBlocks(currentProject.id, selectedChapterId)
      .then((blocks) => {
        if (!cancelled) {
          setParagraphs(blocks.flatMap((b) => contentToParagraphs(b.content)));
        }
      })
      .catch(() => {
        if (!cancelled) setParagraphs([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, currentProject?.id, selectedChapterId]);

  const outlineNodes = currentVolume?.children ?? chapters;

  return (
    <aside
      aria-label="对照阅读分栏"
      className="flex h-full w-[42%] max-w-[520px] min-w-[260px] shrink-0 flex-col border-l border-[var(--separator)] bg-[var(--surface)]"
    >
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[var(--separator)] px-4 py-2.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMode('chapter')}
            className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[12px] transition cursor-pointer ${
              mode === 'chapter'
                ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                : 'text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>对照章节</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('outline')}
            className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[12px] transition cursor-pointer ${
              mode === 'outline'
                ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                : 'text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{currentVolume ? '本卷细纲' : '全书细纲'}</span>
          </button>
        </div>
        <IconButton size="sm" label="关闭对照分栏" onClick={() => setIsReferencePaneOpen(false)}>
          <X />
        </IconButton>
      </div>

      {mode === 'chapter' ? (
        <>
          <div className="shrink-0 border-b border-[var(--separator)] px-4 py-2">
            <select
              aria-label="选择要对照的章节"
              value={selectedChapterId ?? ''}
              onChange={(e) => setReferencePaneNodeId(e.target.value || null)}
              className="ui-select ui-select--sm"
            >
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title}
                  {ch.id === activeNodeId ? '（当前章）' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-3 select-text">
            {selectedChapter && (
              <div className="space-y-1 pb-2 border-b border-[var(--separator)]">
                <h3 className="font-display text-[16px] font-semibold text-[var(--label)]">
                  {selectedChapter.title}
                </h3>
                {selectedChapter.synopsis && (
                  <p className="text-[12px] text-[var(--label-tertiary)] leading-relaxed">
                    {selectedChapter.synopsis}
                  </p>
                )}
              </div>
            )}
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[var(--label-tertiary)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>正在加载正文…</span>
              </div>
            ) : paragraphs.length === 0 ? (
              <p className="py-10 text-center text-[12px] text-[var(--label-tertiary)]">
                这一章还没有正文。
              </p>
            ) : (
              <div className="space-y-3 font-display text-[14px] leading-[1.85] text-[var(--label-secondary)]">
                {paragraphs.map((p, idx) => (
                  <p key={idx} className="indent-[2em]">
                    {p}
                  </p>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {currentVolume && (
            <p className="px-1 font-display text-[14px] font-semibold text-[var(--label)]">
              {currentVolume.title}
            </p>
          )}
          {outlineNodes.map((ch) => (
            <div
              key={ch.id}
              className={`rounded-lg p-3 space-y-1 text-[12px] ${
                ch.id === activeNodeId
                  ? 'bg-[var(--accent-soft)]'
                  : 'bg-[var(--content)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-[var(--label)] truncate">{ch.title}</span>
                <span className="text-[11px] text-[var(--label-tertiary)] tabular-nums shrink-0">
                  {(ch.wordCount || 0).toLocaleString()} 字
                </span>
              </div>
              <p className="text-[var(--label-secondary)] leading-relaxed">
                {ch.synopsis?.trim() || '暂无梗概'}
              </p>
              {(ch.goal || ch.conflict || ch.outcome) && (
                <p className="text-[11px] text-[var(--label-tertiary)] leading-relaxed">
                  {[ch.goal && `推进：${ch.goal}`, ch.conflict && `阻力：${ch.conflict}`, ch.outcome && `结果：${ch.outcome}`]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </aside>
  );
};

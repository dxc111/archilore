// ============================================================================
// Archilore — Zustand Store: Editor & Block Content
// ============================================================================

import { create } from 'zustand';
import { useOutlineStore } from './outline.store';
import type { ContentBlock, CowriteRequestContext, OutlineNode } from '@shared/types/index.js';

interface EditorState {
  blocks: ContentBlock[];
  isSaving: boolean;
  isLoading: boolean;
  lastSavedAt: string | null;
  saveError: string | null;
  loadError: string | null;
  draftText: string;
  focusSnippet: string | null;
  reloadToken: number;
  totalWordCount: number;
  todayWordCount: number;
  dailyTarget: number;

  insertHandler: ((text: string) => void) | null;
  registerInsertHandler: (fn: (text: string) => void) => void;
  insertTextToEditor: (text: string) => void;

  loadBlocks: (projectId: string, nodeId: string) => Promise<ContentBlock[] | null>;
  flushPendingSaves: () => Promise<boolean>;
  discardDeletedDrafts: (target: { projectId?: string; nodeIds?: string[] }) => void;
  flushEditor: (() => Promise<boolean>) | null;
  registerFlushHandler: (fn: (() => Promise<boolean>) | null) => void;
  /** 当前稿纸的光标位置与原文窗口；withSelection 为 true 时带上选段 */
  cursorContext: ((withSelection: boolean) => CowriteRequestContext | null) | null;
  registerCursorContext: (fn: ((withSelection: boolean) => CowriteRequestContext | null) | null) => void;
  saveBlocks: (projectId: string, nodeId: string, blocks: ContentBlock[]) => Promise<boolean>;
  setDraftText: (text: string) => void;
  requestFocusSnippet: (snippet: string) => void;
  requestReload: () => void;
  setBlocks: (blocks: ContentBlock[]) => void;
  setDailyTarget: (target: number) => void;
}

const getTodayDateKey = (): string => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getTodayWordCount = (): number => {
  try {
    const key = `archilore_daily_words_${getTodayDateKey()}`;
    const val = localStorage.getItem(key);
    if (val && !isNaN(Number(val)) && Number(val) >= 0) {
      return Number(val);
    }
  } catch {
    // ignore
  }
  return 0;
};

const persistTodayWordCount = (count: number): void => {
  try {
    const key = `archilore_daily_words_${getTodayDateKey()}`;
    localStorage.setItem(key, String(count));
  } catch {
    // ignore
  }
};

const nodeWordCountMap = new Map<string, number>();

const getInitialDailyTarget = (): number => {
  try {
    const val = localStorage.getItem('archilore_daily_target');
    if (val && !isNaN(Number(val)) && Number(val) > 0) {
      return Number(val);
    }
  } catch {
    // ignore
  }
  return 4000;
};

const pendingSaves = new Map<string, { projectId: string; nodeId: string; blocks: ContentBlock[] }>();
let saving: Promise<boolean> | null = null;
let loadedNodeId = '';
let loadSequence = 0;

export const useEditorStore = create<EditorState>((set, get) => ({
  blocks: [],
  isSaving: false,
  isLoading: false,
  lastSavedAt: null,
  saveError: null,
  loadError: null,
  draftText: '',
  focusSnippet: null,
  reloadToken: 0,
  totalWordCount: 0,
  todayWordCount: getTodayWordCount(),
  dailyTarget: getInitialDailyTarget(),

  flushEditor: null,
  registerFlushHandler: (fn) => set({ flushEditor: fn }),
  cursorContext: null,
  registerCursorContext: (fn) => set({ cursorContext: fn }),
  insertHandler: null,
  registerInsertHandler: (fn) => set({ insertHandler: fn }),
  insertTextToEditor: (text) => {
    const handler = get().insertHandler;
    if (handler) {
      handler(text);
    }
  },
  requestFocusSnippet: (snippet) => set({ focusSnippet: snippet }),
  requestReload: () => set((state) => ({ reloadToken: state.reloadToken + 1 })),
  setDraftText: (text: string) => set({ draftText: text }),

  loadBlocks: async (projectId: string, nodeId: string) => {
    const sequence = ++loadSequence;
    loadedNodeId = nodeId;
    set({ isLoading: true, loadError: null, draftText: '' });
    try {
      const blocks = pendingSaves.get(nodeId)?.blocks ?? await window.api.content.loadBlocks(projectId, nodeId);
      if (sequence !== loadSequence) return null;
      const totalWords = blocks.reduce((sum, b) => sum + (b.wordCount || 0), 0);
      const draftText = blocks
        .map((block) =>
          typeof block.content === 'string' ? block.content.replace(/<[^>]+>/g, ' ') : ''
        )
        .join('\n')
        .replace(/\s+/g, ' ')
        .trim();
      nodeWordCountMap.set(nodeId, totalWords);
      set({ blocks, totalWordCount: totalWords, draftText });
      return blocks;
    } catch (err) {
      if (sequence === loadSequence) set({ loadError: `正文读取失败：${err instanceof Error ? err.message : String(err)}` });
      return null;
    } finally {
      if (sequence === loadSequence) set({ isLoading: false });
    }
  },

  saveBlocks: async (projectId, nodeId, blocks) => {
    pendingSaves.set(nodeId, { projectId, nodeId, blocks });
    return get().flushPendingSaves();
  },

  discardDeletedDrafts: ({ projectId, nodeIds }) => {
    for (const [id, pending] of pendingSaves) {
      if (pending.projectId === projectId || nodeIds?.includes(id)) pendingSaves.delete(id);
    }
    if (!pendingSaves.size) set({ saveError: null });
  },

  flushPendingSaves: () => {
    if (saving) return saving;
    saving = (async () => {
      set({ isSaving: true });
      try {
        while (pendingSaves.size) {
          const pending = pendingSaves.values().next().value;
          if (!pending) break;
          const { projectId, nodeId, blocks } = pending;
          const res = await window.api.content.saveBlocks(projectId, nodeId, blocks);
          if (!res.success) throw new Error('尚未写入磁盘');
          if (pendingSaves.get(nodeId) === pending) pendingSaves.delete(nodeId);
          useOutlineStore.setState((outline) => {
            const refresh = (nodes: OutlineNode[]): OutlineNode[] => nodes.map((node) => ({
              ...node,
              ...(node.id === nodeId ? { wordCount: res.totalWordCount } : {}),
              ...(node.children ? { children: refresh(node.children) } : {}),
            }));
            return {
              roots: refresh(outline.roots),
              activeNode: outline.activeNode?.id === nodeId
                ? { ...outline.activeNode, wordCount: res.totalWordCount }
                : outline.activeNode,
            };
          });
          const prevCount = nodeWordCountMap.get(nodeId) ?? res.totalWordCount;
          const delta = Math.max(0, res.totalWordCount - prevCount);
          nodeWordCountMap.set(nodeId, res.totalWordCount);
          const updatedToday = getTodayWordCount() + delta;
          if (delta > 0) persistTodayWordCount(updatedToday);
          set({
            ...(loadedNodeId === nodeId ? { blocks, totalWordCount: res.totalWordCount } : {}),
            todayWordCount: updatedToday,
            lastSavedAt: new Date().toISOString(),
            saveError: null,
          });
        }
        return true;
      } catch (error: unknown) {
        set({ saveError: `尚未写入磁盘：${error instanceof Error ? error.message : String(error)}` });
        return false;
      } finally {
        set({ isSaving: false });
      }
    })().finally(() => { saving = null; });
    return saving;
  },

  setBlocks: (blocks: ContentBlock[]) => set({ blocks }),
  setDailyTarget: (target: number) => {
    try {
      localStorage.setItem('archilore_daily_target', String(target));
    } catch {
      // ignore
    }
    set({ dailyTarget: target });
  },
}));

// ============================================================================
// Archilore — Zustand Store: Editor & Block Content
// ============================================================================

import { create } from 'zustand';
import type { ContentBlock } from '@shared/types/index.js';

interface EditorState {
  blocks: ContentBlock[];
  isSaving: boolean;
  isLoading: boolean;
  lastSavedAt: string | null;
  saveError: string | null;
  draftText: string;
  focusSnippet: string | null;
  totalWordCount: number;
  todayWordCount: number;
  dailyTarget: number;

  insertHandler: ((text: string) => void) | null;
  registerInsertHandler: (fn: (text: string) => void) => void;
  insertTextToEditor: (text: string) => void;

  loadBlocks: (projectId: string, nodeId: string) => Promise<void>;
  saveBlocks: (projectId: string, nodeId: string, blocks: ContentBlock[]) => Promise<boolean>;
  setDraftText: (text: string) => void;
  requestFocusSnippet: (snippet: string) => void;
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

export const useEditorStore = create<EditorState>((set, get) => ({
  blocks: [],
  isSaving: false,
  isLoading: false,
  lastSavedAt: null,
  saveError: null,
  draftText: '',
  focusSnippet: null,
  totalWordCount: 0,
  todayWordCount: getTodayWordCount(),
  dailyTarget: getInitialDailyTarget(),

  insertHandler: null,
  registerInsertHandler: (fn) => set({ insertHandler: fn }),
  insertTextToEditor: (text) => {
    const handler = get().insertHandler;
    if (handler) {
      handler(text);
    }
  },
  requestFocusSnippet: (snippet) => set({ focusSnippet: snippet }),
  setDraftText: (text: string) => set({ draftText: text }),

  loadBlocks: async (projectId: string, nodeId: string) => {
    set({ isLoading: true, draftText: '' });
    try {
      const blocks = await window.api.content.loadBlocks(projectId, nodeId);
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
    } catch (err) {
      console.error('Failed to load blocks:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  saveBlocks: async (projectId: string, nodeId: string, blocks: ContentBlock[]) => {
    set({ isSaving: true });
    try {
      const res = await window.api.content.saveBlocks(projectId, nodeId, blocks);
      if (res.success) {
        const prevCount = nodeWordCountMap.get(nodeId) ?? res.totalWordCount;
        const delta = Math.max(0, res.totalWordCount - prevCount);
        nodeWordCountMap.set(nodeId, res.totalWordCount);

        const currentToday = getTodayWordCount();
        const updatedToday = currentToday + delta;
        if (delta > 0) {
          persistTodayWordCount(updatedToday);
        }

        set({
          blocks,
          totalWordCount: res.totalWordCount,
          todayWordCount: updatedToday,
          lastSavedAt: new Date().toISOString(),
          saveError: null,
        });
        return true;
      }
      set({ saveError: '尚未写入磁盘' });
      return false;
    } catch (err) {
      console.error('Failed to save blocks:', err);
      set({ saveError: '尚未写入磁盘' });
      return false;
    } finally {
      set({ isSaving: false });
    }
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

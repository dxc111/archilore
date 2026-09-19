// ============================================================================
// ArchiLore — Zustand Store: Editor & Block Content
// ============================================================================

import { create } from 'zustand';
import type { ContentBlock } from '@shared/types/index.js';

interface EditorState {
  blocks: ContentBlock[];
  isSaving: boolean;
  isLoading: boolean;
  lastSavedAt: string | null;
  totalWordCount: number;
  todayWordCount: number;
  dailyTarget: number;

  insertHandler: ((text: string) => void) | null;
  registerInsertHandler: (fn: (text: string) => void) => void;
  insertTextToEditor: (text: string) => void;

  loadBlocks: (projectId: string, nodeId: string) => Promise<void>;
  saveBlocks: (projectId: string, nodeId: string, blocks: ContentBlock[]) => Promise<void>;
  setBlocks: (blocks: ContentBlock[]) => void;
  setDailyTarget: (target: number) => void;
}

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
  totalWordCount: 0,
  todayWordCount: 1250, // 初始示例字数
  dailyTarget: getInitialDailyTarget(),

  insertHandler: null,
  registerInsertHandler: (fn) => set({ insertHandler: fn }),
  insertTextToEditor: (text) => {
    const handler = get().insertHandler;
    if (handler) {
      handler(text);
    }
  },

  loadBlocks: async (projectId: string, nodeId: string) => {
    set({ isLoading: true });
    try {
      const blocks = await window.api.content.loadBlocks(projectId, nodeId);
      const totalWords = blocks.reduce((sum, b) => sum + (b.wordCount || 0), 0);
      set({ blocks, totalWordCount: totalWords });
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
        set((state) => ({
          blocks,
          totalWordCount: res.totalWordCount,
          todayWordCount: state.todayWordCount + 5,
          lastSavedAt: new Date().toLocaleTimeString(),
        }));
      }
    } catch (err) {
      console.error('Failed to save blocks:', err);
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

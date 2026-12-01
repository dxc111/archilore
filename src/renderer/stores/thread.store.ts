// ============================================================================
// Archilore — 线索 Store (thread.store.ts)
// ============================================================================

import { create } from 'zustand';
import type {
  PlotHook,
  CreateHookInput,
  UpdateHookInput,
  HookCategory,
  HookImportance,
} from '@shared/types/index.js';
import { showError, showToast } from './toast.store';

interface ThreadState {
  hooks: PlotHook[];
  isLoading: boolean;
  isKanbanOpen: boolean;
  activeCategoryFilter: HookCategory | 'all';
  activeImportanceFilter: HookImportance | 'all';
  searchQuery: string;
  selectedHookId: string | null;

  // 操作方法
  loadHooks: (projectId: string) => Promise<void>;
  createHook: (input: CreateHookInput) => Promise<boolean>;
  updateHook: (input: UpdateHookInput) => Promise<boolean>;
  deleteHook: (id: string, projectId: string) => Promise<boolean>;
  addBreadcrumb: (id: string, nodeId: string, note: string, projectId: string) => Promise<boolean>;
  resolveHook: (id: string, resolvedNodeId: string, notes: string | undefined, projectId: string) => Promise<boolean>;
  setIsKanbanOpen: (open: boolean) => void;
  setSelectedHookId: (id: string | null) => void;
  setActiveCategoryFilter: (cat: HookCategory | 'all') => void;
  setActiveImportanceFilter: (imp: HookImportance | 'all') => void;
  setSearchQuery: (query: string) => void;
}

export const useThreadStore = create<ThreadState>((set, get) => ({
  hooks: [],
  isLoading: false,
  isKanbanOpen: false,
  activeCategoryFilter: 'all',
  activeImportanceFilter: 'all',
  searchQuery: '',
  selectedHookId: null,

  loadHooks: async (projectId: string) => {
    if (!projectId || !window?.api?.thread) return;
    set({ isLoading: true });
    try {
      const list = await window.api.thread.list(projectId);
      set({ hooks: list || [] });
    } catch (err) {
      console.error('[ThreadStore] Failed to load threads:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  createHook: async (input: CreateHookInput) => {
    if (!window?.api?.thread) return false;
    try {
      const res = await window.api.thread.create(input);
      if (res.success) {
        showToast('已埋下线索', 'success');
        await get().loadHooks(input.projectId);
        return true;
      }
      return false;
    } catch (err) {
      showError('埋下线索', err);
      return false;
    }
  },

  updateHook: async (input: UpdateHookInput) => {
    if (!window?.api?.thread) return false;
    try {
      const res = await window.api.thread.update(input);
      if (res.success) {
        showToast('已更新线索', 'success');
        const currentHooks = get().hooks;
        set({
          hooks: currentHooks.map((h) => (h.id === input.id ? { ...h, ...input } : h)),
        });
        return true;
      }
      return false;
    } catch (err) {
      showError('更新线索', err);
      return false;
    }
  },

  deleteHook: async (id: string, projectId: string) => {
    if (!window?.api?.thread) return false;
    try {
      const res = await window.api.thread.delete(id);
      if (res.success) {
        showToast('已删除线索', 'info');
        await get().loadHooks(projectId);
        return true;
      }
      return false;
    } catch (err) {
      showError('删除线索', err);
      return false;
    }
  },

  addBreadcrumb: async (id: string, nodeId: string, note: string, projectId: string) => {
    if (!window?.api?.thread) return false;
    try {
      const res = await window.api.thread.addBreadcrumb(id, nodeId, note);
      if (res.success) {
        showToast('已记下推进', 'success');
        await get().loadHooks(projectId);
        return true;
      }
      return false;
    } catch (err) {
      showError('记下推进', err);
      return false;
    }
  },

  resolveHook: async (id: string, resolvedNodeId: string, notes: string | undefined, projectId: string) => {
    if (!window?.api?.thread) return false;
    try {
      const res = await window.api.thread.resolve(id, resolvedNodeId, notes);
      if (res.success) {
        showToast('已回收线索', 'success');
        await get().loadHooks(projectId);
        return true;
      }
      return false;
    } catch (err) {
      showError('回收线索', err);
      return false;
    }
  },

  setIsKanbanOpen: (open) => set({ isKanbanOpen: open }),
  setSelectedHookId: (id) => set({ selectedHookId: id }),
  setActiveCategoryFilter: (cat) => set({ activeCategoryFilter: cat }),
  setActiveImportanceFilter: (imp) => set({ activeImportanceFilter: imp }),
  setSearchQuery: (query) => set({ searchQuery: query }),
}));

// ============================================================================
// Archilore — 伏笔暗线与埋坑填坑全生命周期管理 Store (hook.store.ts)
// ============================================================================

import { create } from 'zustand';
import type {
  PlotHook,
  CreateHookInput,
  UpdateHookInput,
  HookCategory,
  HookImportance,
} from '@shared/types/index.js';
import { showToast } from './toast.store';

interface HookState {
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

export const useHookStore = create<HookState>((set, get) => ({
  hooks: [],
  isLoading: false,
  isKanbanOpen: false,
  activeCategoryFilter: 'all',
  activeImportanceFilter: 'all',
  searchQuery: '',
  selectedHookId: null,

  loadHooks: async (projectId: string) => {
    if (!projectId || !window?.api?.hook) return;
    set({ isLoading: true });
    try {
      const list = await window.api.hook.list(projectId);
      set({ hooks: list || [] });
    } catch (err) {
      console.error('[HookStore] Failed to load hooks:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  createHook: async (input: CreateHookInput) => {
    if (!window?.api?.hook) return false;
    try {
      const res = await window.api.hook.create(input);
      if (res.success) {
        showToast('成功埋下一处新伏笔 / 剧情坑位', 'success');
        await get().loadHooks(input.projectId);
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(`创建伏笔失败: ${err.message}`, 'error');
      return false;
    }
  },

  updateHook: async (input: UpdateHookInput) => {
    if (!window?.api?.hook) return false;
    try {
      const res = await window.api.hook.update(input);
      if (res.success) {
        showToast('伏笔设定已更新', 'success');
        const currentHooks = get().hooks;
        set({
          hooks: currentHooks.map((h) => (h.id === input.id ? { ...h, ...input } : h)),
        });
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(`更新伏笔失败: ${err.message}`, 'error');
      return false;
    }
  },

  deleteHook: async (id: string, projectId: string) => {
    if (!window?.api?.hook) return false;
    try {
      const res = await window.api.hook.delete(id);
      if (res.success) {
        showToast('已删除该伏笔记录', 'info');
        await get().loadHooks(projectId);
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(`删除伏笔失败: ${err.message}`, 'error');
      return false;
    }
  },

  addBreadcrumb: async (id: string, nodeId: string, note: string, projectId: string) => {
    if (!window?.api?.hook) return false;
    try {
      const res = await window.api.hook.addBreadcrumb(id, nodeId, note);
      if (res.success) {
        showToast('已在当前章节投喂线索，维持伏笔热度', 'success');
        await get().loadHooks(projectId);
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(`追加线索失败: ${err.message}`, 'error');
      return false;
    }
  },

  resolveHook: async (id: string, resolvedNodeId: string, notes: string | undefined, projectId: string) => {
    if (!window?.api?.hook) return false;
    try {
      const res = await window.api.hook.resolve(id, resolvedNodeId, notes);
      if (res.success) {
        showToast('🎉 成功收束并完满填坑！', 'success');
        await get().loadHooks(projectId);
        return true;
      }
      return false;
    } catch (err: any) {
      showToast(`填坑失败: ${err.message}`, 'error');
      return false;
    }
  },

  setIsKanbanOpen: (open) => set({ isKanbanOpen: open }),
  setSelectedHookId: (id) => set({ selectedHookId: id }),
  setActiveCategoryFilter: (cat) => set({ activeCategoryFilter: cat }),
  setActiveImportanceFilter: (imp) => set({ activeImportanceFilter: imp }),
  setSearchQuery: (query) => set({ searchQuery: query }),
}));

// ============================================================================
// Archilore — Zustand Store: Workspace / IP 宇宙
// 管理多 IP 宇宙母体、资产隔离与系列作品归属
// ============================================================================

import { create } from 'zustand';
import type { Workspace } from '@shared/types/index.js';
import { useProjectStore } from './project.store.js';
import { toast } from 'sonner';

interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  isLoading: boolean;
  isWorkspaceModalOpen: boolean;
  editingWorkspaceId: string | null;

  fetchWorkspaces: () => Promise<void>;
  setActiveWorkspaceId: (id: string) => Promise<void>;
  createWorkspace: (
    name: string,
    description?: string,
    color?: string,
    icon?: string
  ) => Promise<Workspace>;
  updateWorkspace: (id: string, updates: Partial<Workspace>) => Promise<Workspace>;
  deleteWorkspace: (id: string) => Promise<void>;
  setIsWorkspaceModalOpen: (open: boolean) => void;
  openWorkspaceModal: (editWsId?: string) => void;
  setEditingWorkspaceId: (id: string | null) => void;
  getActiveWorkspace: () => Workspace | undefined;
  getVaultPath: (workspaceId: string) => Promise<string>;
  setVaultPath: (workspaceId: string, customPath?: string) => Promise<string | null>;
  revealVault: (workspaceId: string) => Promise<string>;
  syncVault: (
    workspaceId: string
  ) => Promise<{ success: boolean; path: string; filesCount: number }>;
}

const getInitialWorkspaceId = (): string => {
  try {
    const saved = localStorage.getItem('archilore_active_workspace');
    if (saved) return saved;
  } catch {
    // ignore
  }
  return 'default';
};

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: getInitialWorkspaceId(),
  isLoading: false,
  isWorkspaceModalOpen: false,
  editingWorkspaceId: null,

  getActiveWorkspace: () => {
    const { workspaces, activeWorkspaceId } = get();
    return (
      workspaces.find((w) => w.id === activeWorkspaceId) ||
      workspaces.find((w) => w.id === 'default') ||
      workspaces[0]
    );
  },

  fetchWorkspaces: async () => {
    set({ isLoading: true });
    try {
      const list = await window.api.workspace.list();
      set({ workspaces: list });

      const currentActiveId = get().activeWorkspaceId;
      // 验证当前选中的 activeWorkspaceId 是否依然有效
      if (list.length > 0 && !list.some((w) => w.id === currentActiveId)) {
        const fallback = list[0].id;
        get().setActiveWorkspaceId(fallback);
      }
    } catch (err) {
      console.error('Failed to fetch workspaces:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  setActiveWorkspaceId: async (id: string) => {
    try {
      localStorage.setItem('archilore_active_workspace', id);
    } catch {
      // ignore
    }
    set({ activeWorkspaceId: id });
    // 联动刷新该 IP 宇宙下的作品列表
    await useProjectStore.getState().fetchProjects(id);
  },

  createWorkspace: async (name: string, description = '', color = '#0ea5e9', icon = 'Sparkles') => {
    set({ isLoading: true });
    try {
      const ws = await window.api.workspace.create({
        name: name.trim(),
        description: description.trim(),
        color,
        icon,
      });
      await get().fetchWorkspaces();
      await get().setActiveWorkspaceId(ws.id);
      set({ isWorkspaceModalOpen: false });
      toast.success(`成功开启全新 IP 宇宙【${ws.name}】`);
      return ws;
    } catch (err) {
      console.error('Failed to create workspace:', err);
      toast.error('创建 IP 宇宙失败');
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  updateWorkspace: async (id: string, updates: Partial<Workspace>) => {
    try {
      const updated = await window.api.workspace.update({ ...updates, id });
      await get().fetchWorkspaces();
      toast.success('宇宙信息已更新');
      return updated;
    } catch (err) {
      console.error('Failed to update workspace:', err);
      toast.error('更新失败');
      throw err;
    }
  },

  deleteWorkspace: async (id: string) => {
    if (id === 'default') {
      toast.error('主创世宇宙为系统根基，不可删除');
      return;
    }
    try {
      await window.api.workspace.delete(id);
      toast.info('已解散该 IP 宇宙，属下作品已归并至主创世宇宙');
      await get().setActiveWorkspaceId('default');
      await get().fetchWorkspaces();
    } catch (err) {
      console.error('Failed to delete workspace:', err);
      toast.error('删除宇宙失败');
    }
  },

  getVaultPath: async (workspaceId: string) => {
    return window.api.workspace.getVaultPath(workspaceId);
  },

  setVaultPath: async (workspaceId: string, customPath?: string) => {
    const res = await window.api.workspace.setVaultPath(workspaceId, customPath);
    if (res) {
      await get().fetchWorkspaces();
      toast.success('已更新物理 Vault 目录');
    }
    return res;
  },

  revealVault: async (workspaceId: string) => {
    try {
      const p = await window.api.workspace.revealVault(workspaceId);
      toast.success('已在系统访达中定位 Vault 目录');
      return p;
    } catch (err) {
      toast.error(`定位目录失败: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  },

  syncVault: async (workspaceId: string) => {
    try {
      toast.info('正在将宇宙作品与公理全量镜像导出至磁盘 Vault...');
      const res = await window.api.workspace.syncVault(workspaceId);
      toast.success(`成功同步 ${res.filesCount} 个文件至本地 Vault！`);
      return res;
    } catch (err) {
      toast.error(`同步失败: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  },

  setIsWorkspaceModalOpen: (open: boolean) =>
    set({ isWorkspaceModalOpen: open, editingWorkspaceId: open ? get().editingWorkspaceId : null }),
  openWorkspaceModal: (editWsId?: string) =>
    set({ isWorkspaceModalOpen: true, editingWorkspaceId: editWsId || null }),
  setEditingWorkspaceId: (id: string | null) => set({ editingWorkspaceId: id }),
}));

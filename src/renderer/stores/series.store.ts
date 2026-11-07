// ============================================================================
// Archilore — Zustand Store: 系列 (Series)
// 系列是可选的：单本书不属于任何系列，也不与其他书共享设定。
// 当前书属于哪个系列，以 currentProject.seriesId 为准，这里不另存“当前系列”。
// ============================================================================

import { create } from 'zustand';
import type { Series } from '@shared/types/index.js';
import { useProjectStore } from './project.store.js';
import { toast } from 'sonner';

interface SeriesState {
  series: Series[];
  isLoading: boolean;
  isSeriesModalOpen: boolean;
  /** 打开管理窗口时聚焦的系列；null 表示列表 */
  focusSeriesId: string | null;

  fetchSeries: () => Promise<void>;
  getSeries: (id: string | null | undefined) => Series | undefined;
  /** 新建系列；projectIds 中的书一并移入 */
  createSeries: (
    name: string,
    options?: { description?: string; projectIds?: string[] }
  ) => Promise<Series>;
  updateSeries: (id: string, updates: Partial<Series>) => Promise<Series>;
  /** 解散系列：书变回单本，保留系列文风的副本 */
  deleteSeries: (id: string) => Promise<void>;
  /** 加入系列，或以 null 移出系列 */
  setProjectSeries: (projectId: string, seriesId: string | null) => Promise<void>;
  openSeriesModal: (focusSeriesId?: string | null) => void;
  setIsSeriesModalOpen: (open: boolean) => void;

  getVaultPath: () => Promise<string>;
  setVaultPath: (customPath?: string) => Promise<string | null>;
  revealVault: () => Promise<string>;
  syncVault: () => Promise<{ success: boolean; path: string; filesCount: number }>;
}

/** 书架、当前书与设定都依赖系列归属，变更后一起刷新。 */
async function refreshBooks(): Promise<void> {
  const projects = useProjectStore.getState();
  await projects.fetchProjects();
  const current = projects.currentProject;
  if (current) await useProjectStore.getState().refreshCurrentProject();
}

export const useSeriesStore = create<SeriesState>((set, get) => ({
  series: [],
  isLoading: false,
  isSeriesModalOpen: false,
  focusSeriesId: null,

  fetchSeries: async () => {
    set({ isLoading: true });
    try {
      set({ series: await window.api.series.list() });
    } catch (err) {
      console.error('Failed to fetch series:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  getSeries: (id) => (id ? get().series.find((item) => item.id === id) : undefined),

  createSeries: async (name, options = {}) => {
    set({ isLoading: true });
    try {
      const created = await window.api.series.create(
        { name: name.trim(), description: options.description?.trim() ?? '' },
        options.projectIds
      );
      await get().fetchSeries();
      if (options.projectIds?.length) await refreshBooks();
      toast.success(`已建立系列《${created.name}》`);
      return created;
    } catch (err) {
      toast.error('暂时无法建立系列');
      throw err;
    } finally {
      set({ isLoading: false });
    }
  },

  updateSeries: async (id, updates) => {
    try {
      const updated = await window.api.series.update({ ...updates, id });
      await get().fetchSeries();
      return updated;
    } catch (err) {
      toast.error('系列没有保存，请重试');
      throw err;
    }
  },

  deleteSeries: async (id) => {
    try {
      await window.api.series.delete(id);
      await get().fetchSeries();
      await refreshBooks();
      toast.info('已解散系列。其中的书变为单本，各自保留原来的文风。');
    } catch (err) {
      toast.error('暂时无法解散系列');
      throw err;
    }
  },

  setProjectSeries: async (projectId, seriesId) => {
    try {
      await window.api.project.setSeries(projectId, seriesId);
      await refreshBooks();
      const name = get().getSeries(seriesId)?.name;
      toast.success(name ? `已加入系列《${name}》` : '已移出系列，这本书现在单独保存设定');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '暂时无法调整系列');
      throw err;
    }
  },

  openSeriesModal: (focusSeriesId = null) => set({ isSeriesModalOpen: true, focusSeriesId }),
  setIsSeriesModalOpen: (open) =>
    set({ isSeriesModalOpen: open, focusSeriesId: open ? get().focusSeriesId : null }),

  getVaultPath: () => window.api.vault.getPath(),

  setVaultPath: async (customPath) => {
    const res = await window.api.vault.setPath(customPath);
    if (res) toast.success('已更换导出文件夹');
    return res;
  },

  revealVault: async () => {
    try {
      return await window.api.vault.reveal();
    } catch (err) {
      toast.error(`打不开文件夹：${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  },

  syncVault: async () => {
    try {
      const res = await window.api.vault.sync();
      toast.success(`已导出 ${res.filesCount} 个文件`);
      return res;
    } catch (err) {
      toast.error(`导出失败：${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  },
}));


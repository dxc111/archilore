// ============================================================================
// Archilore — Zustand Store: 场景与地理空间管理 (Location & Scene Store)
// ============================================================================

import { create } from 'zustand';
import type { Location, LocationProposalPayload } from '@shared/types/index.js';
import { showError, showToast } from './toast.store.js';

interface LocationState {
  locations: Location[];
  isLoading: boolean;
  activeLocationId: string | null;
  isLocationModalOpen: boolean;
  editingLocation: Location | null;

  fetchLocations: (projectId: string) => Promise<void>;
  createLocation: (data: Partial<Location> & { projectId: string }) => Promise<Location | null>;
  updateLocation: (id: string, data: Partial<Location>) => Promise<Location | null>;
  deleteLocation: (id: string) => Promise<void>;
  toggleLocationScope: (id: string) => Promise<void>;
  openCreateLocationModal: (initialData?: Partial<Location>) => void;
  openEditLocationModal: (location: Location) => void;
  closeLocationModal: () => void;
}

export const useLocationStore = create<LocationState>((set, get) => ({
  locations: [],
  isLoading: false,
  activeLocationId: null,
  isLocationModalOpen: false,
  editingLocation: null,

  fetchLocations: async (projectId: string) => {
    set({ isLoading: true });
    try {
      const locations = await window.api.location.list(projectId);
      set({ locations: Array.isArray(locations) ? locations : [] });
    } catch (err) {
      console.error(`Failed to fetch locations for project ${projectId}:`, err);
    } finally {
      set({ isLoading: false });
    }
  },

  createLocation: async (data: Partial<Location> & { projectId: string }) => {
    try {
      const created = await window.api.location.create(data);
      if (created) {
        set((state) => ({
          locations: [created, ...state.locations.filter((l) => l.id !== created.id)],
        }));
        showToast(`已保存地点「${created.name}」`, 'success');
        return created;
      }
      return null;
    } catch (err) {
      console.error('Failed to create location:', err);
      showToast('创建场景地点失败', 'error');
      return null;
    }
  },

  updateLocation: async (id: string, data: Partial<Location>) => {
    try {
      const updated = await window.api.location.update({ id, ...data });
      if (updated) {
        set((state) => ({
          locations: state.locations.map((l) => (l.id === id ? updated : l)),
        }));
        showToast(`已更新地点「${updated.name}」`, 'success');
        return updated;
      }
      return null;
    } catch (err) {
      console.error(`Failed to update location ${id}:`, err);
      showError('保存地点', err);
      return null;
    }
  },

  deleteLocation: async (id: string) => {
    try {
      await window.api.location.delete(id);
      set((state) => ({
        locations: state.locations.filter((l) => l.id !== id),
        activeLocationId: state.activeLocationId === id ? null : state.activeLocationId,
      }));
      showToast('已删除地点', 'success');
    } catch (err) {
      console.error(`Failed to delete location ${id}:`, err);
      showError('删除地点', err);
    }
  },

  toggleLocationScope: async (id: string) => {
    try {
      const updated = await window.api.location.toggleScope(id);
      if (updated) {
        set((state) => ({
          locations: state.locations.map((l) => (l.id === id ? updated : l)),
        }));
        const scopeLabel = updated.scope === 'series' ? '系列里的书都能用' : '只在这本书里使用';
        showToast(`地点「${updated.name}」现在${scopeLabel}`, 'success');
      }
    } catch (err) {
      console.error(`Failed to toggle location scope ${id}:`, err);
      showError('修改共享范围', err);
    }
  },

  openCreateLocationModal: (initialData?: Partial<Location>) => {
    const dummy: Location = {
      id: '',
      scope: 'project',
      name: initialData?.name || '',
      type: initialData?.type || 'landmark',
      summary: initialData?.summary || '',
      description: initialData?.description || '',
      visualAnchorPrompt: initialData?.visualAnchorPrompt || '',
      factions: initialData?.factions || [],
      rules: initialData?.rules || [],
      createdAt: '',
      updatedAt: '',
    };
    set({
      isLocationModalOpen: true,
      editingLocation: dummy,
    });
  },

  openEditLocationModal: (location: Location) => {
    set({
      isLocationModalOpen: true,
      editingLocation: location,
    });
  },

  closeLocationModal: () => {
    set({
      isLocationModalOpen: false,
      editingLocation: null,
    });
  },
}));

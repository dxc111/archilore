// ============================================================================
// Archilore — Zustand Store: 宇宙万物灵感起名工坊 (Naming Forge Store)
// ============================================================================

import { create } from 'zustand';
import type {
  NamingCategory,
  NamingCandidate,
  NamingRequestPayload,
  NamingResult,
} from '@shared/types/index.js';
import { useProjectStore } from './project.store.js';
import { useWorkspaceStore } from './workspace.store.js';
import { useAgentStore } from './agent.store.js';
import { showToast } from './toast.store.js';

interface NamingState {
  isNamingForgeOpen: boolean;
  activeCategory: NamingCategory;
  candidates: NamingCandidate[];
  isLoading: boolean;
  usedFallback: boolean;
  collisionCount: number;

  // 筛选与提示状态
  hint: string;
  genre: string;
  surname: string;
  gender: 'male' | 'female' | 'neutral' | 'all';
  tier: string;
  element: string;

  // Actions
  openNamingForge: (category?: NamingCategory, initialHint?: string) => void;
  closeNamingForge: () => void;
  setActiveCategory: (category: NamingCategory) => void;
  setHint: (hint: string) => void;
  setSurname: (surname: string) => void;
  setGender: (gender: 'male' | 'female' | 'neutral' | 'all') => void;
  setTier: (tier: string) => void;
  setElement: (element: string) => void;

  generateCandidates: () => Promise<void>;
  quickGenerateInPlace: (payload: Partial<NamingRequestPayload> & { category: NamingCategory }) => Promise<NamingCandidate[]>;
}

export const useNamingStore = create<NamingState>((set, get) => ({
  isNamingForgeOpen: false,
  activeCategory: 'character',
  candidates: [],
  isLoading: false,
  usedFallback: false,
  collisionCount: 0,

  hint: '',
  genre: '',
  surname: '',
  gender: 'all',
  tier: '',
  element: '',

  openNamingForge: (category = 'character', initialHint = '') => {
    set({
      isNamingForgeOpen: true,
      activeCategory: category,
      hint: initialHint,
    });
    // 打开时若候选为空则自动推演一次
    if (get().candidates.length === 0) {
      get().generateCandidates();
    }
  },

  closeNamingForge: () => set({ isNamingForgeOpen: false }),

  setActiveCategory: (category) => {
    set({ activeCategory: category, candidates: [] });
    // 切换标签时自动触发生成
    setTimeout(() => {
      get().generateCandidates();
    }, 50);
  },

  setHint: (hint) => set({ hint }),
  setSurname: (surname) => set({ surname }),
  setGender: (gender) => set({ gender }),
  setTier: (tier) => set({ tier }),
  setElement: (element) => set({ element }),

  generateCandidates: async () => {
    const { activeCategory, hint, surname, gender, tier, element } = get();
    const currentProject = useProjectStore.getState().currentProject;
    const currentWorkspace = useWorkspaceStore.getState().getActiveWorkspace();
    const { activeProvider, activeModelId } = useAgentStore.getState();

    const workspaceGenre =
      typeof currentWorkspace?.settings === 'string'
        ? (JSON.parse(currentWorkspace.settings || '{}')?.writingStyle?.tone as string | undefined)
        : currentWorkspace?.settings?.writingStyle?.tone;

    set({ isLoading: true });

    try {
      const payload: NamingRequestPayload = {
        category: activeCategory,
        count: 6,
        projectId: currentProject?.id,
        workspaceId: currentWorkspace?.id,
        hint: hint.trim() || undefined,
        genre: workspaceGenre || undefined,
        surname: surname.trim() || undefined,
        gender: gender !== 'all' ? gender : undefined,
        tier: tier.trim() || undefined,
        element: element.trim() || undefined,
        provider: activeProvider,
        modelId: activeModelId,
      };

      const result: NamingResult = await window.api.agent.generateNames(payload);

      set({
        candidates: result.candidates || [],
        usedFallback: result.usedFallback,
        collisionCount: result.existingCollisionCount,
      });

      if (result.existingCollisionCount > 0) {
        showToast(`已为您自动避让 ${result.existingCollisionCount} 个在册重名`, 'info');
      }
    } catch (err) {
      console.error('Failed to generate names:', err);
      showToast('推演名称遇到异常，已转用本地规则保底', 'warning');
    } finally {
      set({ isLoading: false });
    }
  },

  quickGenerateInPlace: async (options) => {
    const currentProject = useProjectStore.getState().currentProject;
    const currentWorkspace = useWorkspaceStore.getState().getActiveWorkspace();
    const { activeProvider, activeModelId } = useAgentStore.getState();

    const workspaceGenre =
      typeof currentWorkspace?.settings === 'string'
        ? (JSON.parse(currentWorkspace.settings || '{}')?.writingStyle?.tone as string | undefined)
        : currentWorkspace?.settings?.writingStyle?.tone;

    try {
      const payload: NamingRequestPayload = {
        category: options.category,
        count: options.count || 5,
        projectId: currentProject?.id,
        workspaceId: currentWorkspace?.id,
        hint: options.hint,
        genre: options.genre || workspaceGenre,
        gender: options.gender,
        surname: options.surname,
        tier: options.tier,
        element: options.element,
        provider: activeProvider,
        modelId: activeModelId,
      };

      const result: NamingResult = await window.api.agent.generateNames(payload);
      return result.candidates || [];
    } catch (err) {
      console.error('Failed to quick generate names:', err);
      return [];
    }
  },
}));

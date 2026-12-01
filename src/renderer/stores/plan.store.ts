import { create } from 'zustand';
import type { Beat, BeatStatus, DraftMark } from '../../shared/types/outline';

export type CenterView = 'editor' | 'plan';

interface PlanState {
  centerView: CenterView;
  beatsByNode: Record<string, Beat[]>;
  draftsByNode: Record<string, DraftMark[]>;
  activeBeatId: string | null;
  setCenterView: (view: CenterView) => void;
  setActiveBeatId: (beatId: string | null) => void;
  fetchBeats: (projectId: string, nodeId: string) => Promise<Beat[]>;
  fetchProjectBeats: (projectId: string) => Promise<void>;
  createBeat: (
    projectId: string,
    nodeId: string,
    text: string,
    targetWords?: number
  ) => Promise<Beat | null>;
  updateBeat: (
    projectId: string,
    nodeId: string,
    beatId: string,
    patch: { text?: string; status?: BeatStatus; targetWords?: number }
  ) => Promise<Beat | null>;
  deleteBeat: (projectId: string, nodeId: string, beatId: string) => Promise<void>;
  reorderBeats: (projectId: string, nodeId: string, beatIds: string[]) => Promise<void>;
  fetchDrafts: (projectId: string, nodeId: string) => Promise<DraftMark[]>;
  confirmAllDrafts: (projectId: string, nodeId: string) => Promise<void>;
  deleteDraft: (projectId: string, nodeId: string, draftId: string) => Promise<void>;
}

export const usePlanStore = create<PlanState>((set, get) => ({
  centerView: 'editor',
  beatsByNode: {},
  draftsByNode: {},
  activeBeatId: null,

  setCenterView: (centerView) => set({ centerView }),
  setActiveBeatId: (activeBeatId) => set({ activeBeatId }),

  fetchBeats: async (projectId, nodeId) => {
    const beats = await window.api.beat.list(projectId, nodeId);
    set((s) => ({
      beatsByNode: { ...s.beatsByNode, [nodeId]: beats },
    }));
    return beats;
  },

  fetchProjectBeats: async (projectId) => {
    const all = await window.api.beat.listProject(projectId);
    const grouped: Record<string, Beat[]> = {};
    for (const beat of all) {
      if (!grouped[beat.nodeId]) grouped[beat.nodeId] = [];
      grouped[beat.nodeId].push(beat);
    }
    set({ beatsByNode: grouped });
  },

  createBeat: async (projectId, nodeId, text, targetWords = 0) => {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const created = await window.api.beat.create(projectId, nodeId, {
      text: trimmed,
      origin: 'author',
      targetWords,
    });
    set((s) => ({
      beatsByNode: {
        ...s.beatsByNode,
        [nodeId]: [...(s.beatsByNode[nodeId] ?? []), created],
      },
    }));
    return created;
  },

  updateBeat: async (projectId, nodeId, beatId, patch) => {
    const updated = await window.api.beat.update(projectId, beatId, {
      ...patch,
      ...(patch.text !== undefined ? { origin: 'author' as const } : {}),
    });
    set((s) => ({
      beatsByNode: {
        ...s.beatsByNode,
        [nodeId]: (s.beatsByNode[nodeId] ?? []).map((b) => (b.id === beatId ? updated : b)),
      },
    }));
    return updated;
  },

  deleteBeat: async (projectId, nodeId, beatId) => {
    await window.api.beat.delete(projectId, beatId);
    set((s) => ({
      beatsByNode: {
        ...s.beatsByNode,
        [nodeId]: (s.beatsByNode[nodeId] ?? []).filter((b) => b.id !== beatId),
      },
      activeBeatId: get().activeBeatId === beatId ? null : get().activeBeatId,
    }));
  },

  reorderBeats: async (projectId, nodeId, beatIds) => {
    const ordered = await window.api.beat.reorder(projectId, nodeId, beatIds);
    set((s) => ({
      beatsByNode: { ...s.beatsByNode, [nodeId]: ordered },
    }));
  },

  fetchDrafts: async (projectId, nodeId) => {
    const drafts = await window.api.draft.list(projectId, nodeId);
    set((s) => ({
      draftsByNode: { ...s.draftsByNode, [nodeId]: drafts },
    }));
    return drafts;
  },

  confirmAllDrafts: async (projectId, nodeId) => {
    await window.api.draft.confirmAll(projectId, nodeId);
    await get().fetchDrafts(projectId, nodeId);
  },

  deleteDraft: async (projectId, nodeId, draftId) => {
    await window.api.draft.delete(projectId, draftId);
    set((s) => ({
      draftsByNode: {
        ...s.draftsByNode,
        [nodeId]: (s.draftsByNode[nodeId] ?? []).filter((d) => d.id !== draftId),
      },
    }));
  },
}));

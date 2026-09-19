// ============================================================================
// ArchiLore — Zustand Store: Outline Tree
// ============================================================================

import { create } from 'zustand';
import type { OutlineNode } from '@shared/types/index.js';

interface OutlineState {
  roots: OutlineNode[];
  activeNodeId: string | null;
  activeNode: OutlineNode | null;
  isLoading: boolean;

  loadOutline: (projectId: string) => Promise<void>;
  setActiveNodeId: (id: string) => void;
  createNode: (
    projectId: string,
    title: string,
    parentId?: string | null,
    level?: string
  ) => Promise<void>;
  updateNode: (id: string, data: Partial<OutlineNode>) => Promise<void>;
  deleteNode: (id: string, projectId: string) => Promise<void>;
}

// 辅助函数：深度遍历查找节点
function findNodeInTree(nodes: OutlineNode[], id: string): OutlineNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    // 如果存在子节点数组
    if ((node as any).children && (node as any).children.length > 0) {
      const found = findNodeInTree((node as any).children, id);
      if (found) return found;
    }
  }
  return null;
}

export const useOutlineStore = create<OutlineState>((set, get) => ({
  roots: [],
  activeNodeId: null,
  activeNode: null,
  isLoading: false,

  loadOutline: async (projectId: string) => {
    set({ isLoading: true });
    try {
      const data = await window.api.outline.load(projectId);
      set({ roots: data.roots });

      // 如果当前没有选中的节点，默认选中第一个可用叶子节点或根节点
      if (!get().activeNodeId && data.roots.length > 0) {
        const first = data.roots[0];
        set({ activeNodeId: first.id, activeNode: first });
      } else if (get().activeNodeId) {
        const current = findNodeInTree(data.roots, get().activeNodeId!);
        if (current) set({ activeNode: current });
      }
    } catch (err) {
      console.error('Failed to load outline:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  setActiveNodeId: (id: string) => {
    const node = findNodeInTree(get().roots, id);
    set({ activeNodeId: id, activeNode: node || null });
  },

  createNode: async (
    projectId: string,
    title: string,
    parentId?: string | null,
    level = 'chapter'
  ) => {
    try {
      await window.api.outline.createNode({
        projectId,
        title,
        parentId: parentId || null,
        level: level as any,
      });
      await get().loadOutline(projectId);
    } catch (err) {
      console.error('Failed to create outline node:', err);
    }
  },

  updateNode: async (id: string, data: Partial<OutlineNode>) => {
    try {
      const updated = await window.api.outline.updateNode({ id, ...data });
      set((state) => ({
        activeNode: state.activeNodeId === id ? { ...state.activeNode!, ...updated } : state.activeNode,
      }));
      if (data.projectId) {
        await get().loadOutline(data.projectId);
      }
    } catch (err) {
      console.error('Failed to update outline node:', err);
    }
  },

  deleteNode: async (id: string, projectId: string) => {
    try {
      await window.api.outline.deleteNode(id);
      if (get().activeNodeId === id) {
        set({ activeNodeId: null, activeNode: null });
      }
      await get().loadOutline(projectId);
    } catch (err) {
      console.error('Failed to delete outline node:', err);
    }
  },
}));

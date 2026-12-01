// ============================================================================
// Archilore — Zustand Store: Outline Tree
// ============================================================================

import { create } from 'zustand';
import { useEditorStore } from './editor.store';
import { showToast } from './toast.store';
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
  ) => Promise<OutlineNode | null>;
  updateNode: (id: string, data: Partial<OutlineNode>) => Promise<void>;
  deleteNode: (id: string, projectId: string) => Promise<void>;
  fetchTrashNodes: (
    projectId?: string
  ) => Promise<(OutlineNode & { projectName?: string; parentTitle?: string })[]>;
  restoreNode: (id: string, projectId: string) => Promise<void>;
  destroyNode: (id: string, projectId?: string) => Promise<void>;
  clearTrashNodes: (projectId?: string) => Promise<void>;
  moveNode: (id: string, direction: 'up' | 'down', projectId: string) => Promise<void>;
  changeNodeLevel: (
    id: string,
    newLevel: 'volume' | 'chapter',
    newParentId: string | null,
    projectId: string
  ) => Promise<void>;
  moveToVolume: (id: string, targetVolumeId: string | null, projectId: string) => Promise<void>;
  reorderNode: (
    id: string,
    parentId: string | null,
    targetIndex: number,
    projectId: string
  ) => Promise<void>;
}

// 辅助函数：深度遍历查找节点
function findNodeInTree(nodes: OutlineNode[], id: string): OutlineNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.children && node.children.length > 0) {
      const found = findNodeInTree(node.children, id);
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
        const first = data.roots[0].children?.[0] || data.roots[0];
        set({ activeNodeId: first.id, activeNode: first });
      } else if (get().activeNodeId) {
        const current = findNodeInTree(data.roots, get().activeNodeId!);
        if (current) {
          set({ activeNode: current });
        } else if (data.roots.length > 0) {
          const first = data.roots[0].children?.[0] || data.roots[0];
          set({ activeNodeId: first.id, activeNode: first });
        } else {
          set({ activeNodeId: null, activeNode: null });
        }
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
  ): Promise<OutlineNode | null> => {
    try {
      const newNode = await window.api.outline.createNode({
        projectId,
        title,
        parentId: parentId || null,
        level: level as any,
      });
      await get().loadOutline(projectId);
      if (newNode && newNode.id) {
        get().setActiveNodeId(newNode.id);
      }
      return newNode;
    } catch (err) {
      console.error('Failed to create outline node:', err);
      return null;
    }
  },

  updateNode: async (id: string, data: Partial<OutlineNode>) => {
    try {
      if (data.status === 'finalized') {
        const editor = useEditorStore.getState();
        if (!await (editor.flushEditor?.() ?? editor.flushPendingSaves())) {
          showToast('正文尚未保存，请重试保存后再定稿', 'error');
          return;
        }
      }
      const updated = await window.api.outline.updateNode({ id, ...data });
      set((state) => ({
        activeNode:
          state.activeNodeId === id ? { ...state.activeNode!, ...updated } : state.activeNode,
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
      const res = await window.api.outline.deleteNode(id);
      if (!res || !res.success) {
        throw new Error('删除大纲节点失败');
      }
      await get().loadOutline(projectId);

      const currentRoots = get().roots;
      const currentActive = get().activeNodeId;
      if (!currentActive || !findNodeInTree(currentRoots, currentActive)) {
        if (currentRoots.length > 0) {
          const first = currentRoots[0].children?.[0] || currentRoots[0];
          set({ activeNodeId: first.id, activeNode: first });
        } else {
          set({ activeNodeId: null, activeNode: null });
        }
      }
    } catch (err) {
      console.error('Failed to delete outline node:', err);
      throw err;
    }
  },

  fetchTrashNodes: async (projectId?: string) => {
    try {
      return await window.api.outline.trashList(projectId);
    } catch (err) {
      console.error('Failed to fetch trash outline nodes:', err);
      return [];
    }
  },

  restoreNode: async (id: string, projectId: string) => {
    try {
      const res = await window.api.outline.restoreNode(id);
      if (!res || !res.success) {
        throw new Error('恢复大纲节点失败');
      }
      await get().loadOutline(projectId);
    } catch (err) {
      console.error('Failed to restore outline node:', err);
      throw err;
    }
  },

  destroyNode: async (id: string, projectId?: string) => {
    try {
      const trash = await window.api.outline.trashList(projectId);
      const deleted = new Set([id]);
      for (let size = 0; size !== deleted.size;) {
        size = deleted.size;
        for (const node of trash) if (node.parentId && deleted.has(node.parentId)) deleted.add(node.id);
      }
      const res = await window.api.outline.destroyNode(id);
      if (!res || !res.success) {
        throw new Error('永久删除失败');
      }
      useEditorStore.getState().discardDeletedDrafts({ nodeIds: [...deleted] });
      if (projectId) {
        await get().loadOutline(projectId);
      }
    } catch (err) {
      console.error('Failed to permanently destroy outline node:', err);
      throw err;
    }
  },

  clearTrashNodes: async (projectId?: string) => {
    try {
      const trash = await window.api.outline.trashList(projectId);
      const res = await window.api.outline.clearTrash(projectId);
      if (!res || !res.success) {
        throw new Error('清空大纲回收站失败');
      }
      useEditorStore.getState().discardDeletedDrafts({ nodeIds: trash.map((node) => node.id) });
      if (projectId) {
        await get().loadOutline(projectId);
      }
    } catch (err) {
      console.error('Failed to clear trash outline nodes:', err);
      throw err;
    }
  },

  moveNode: async (id: string, direction: 'up' | 'down', projectId: string) => {
    const roots = get().roots;
    // 寻找同级兄弟节点
    let siblings: OutlineNode[] = [];
    const rootIndex = roots.findIndex((r) => r.id === id);

    if (rootIndex !== -1) {
      siblings = roots;
    } else {
      for (const r of roots) {
        if (r.children && r.children.some((c) => c.id === id)) {
          siblings = r.children;
          break;
        }
      }
    }

    const currentIndex = siblings.findIndex((s) => s.id === id);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= siblings.length) return;

    const currentNode = siblings[currentIndex];
    const targetNode = siblings[targetIndex];

    try {
      // 保证各节点具备不同有序的 sort_order
      const currentOrder = currentNode.order ?? currentIndex;
      let targetOrder = targetNode.order ?? targetIndex;

      // 如果两者顺序值相同，先按索引生成差值
      if (currentOrder === targetOrder) {
        targetOrder = direction === 'up' ? currentOrder - 1 : currentOrder + 1;
      }

      await window.api.outline.updateNode({ id: currentNode.id, order: targetOrder });
      await window.api.outline.updateNode({ id: targetNode.id, order: currentOrder });
      await get().loadOutline(projectId);
    } catch (err) {
      console.error('Failed to move outline node:', err);
    }
  },

  changeNodeLevel: async (
    id: string,
    newLevel: 'volume' | 'chapter',
    newParentId: string | null,
    projectId: string
  ) => {
    try {
      const node = findNodeInTree(get().roots, id);
      if (!node) return;

      // 如果卷降为章节，其原本属下的章节全部升至根目录，防止孤儿节点遗失
      if (node.level === 'volume' && newLevel === 'chapter' && node.children?.length) {
        for (const child of node.children) {
          await window.api.outline.updateNode({ id: child.id, parentId: null });
        }
      }

      await window.api.outline.updateNode({
        id,
        level: newLevel,
        parentId: newParentId ?? null,
      });
      await get().loadOutline(projectId);
    } catch (err) {
      console.error('Failed to change outline node level:', err);
    }
  },

  moveToVolume: async (id: string, targetVolumeId: string | null, projectId: string) => {
    try {
      await window.api.outline.updateNode({
        id,
        parentId: targetVolumeId ?? null,
      });
      await get().loadOutline(projectId);
    } catch (err) {
      console.error('Failed to move outline node to volume:', err);
    }
  },

  reorderNode: async (
    id: string,
    parentId: string | null,
    targetIndex: number,
    projectId: string
  ) => {
    await window.api.outline.reorder(projectId, id, parentId, targetIndex);
    await get().loadOutline(projectId);
  },
}));

import { describe, it, expect, vi } from 'vitest';
import type { OutlineNode } from '@shared/types/index.js';

describe('大纲分卷与章节删除级联验证 (Outline Volume & Chapter Deletion Logic)', () => {
  // 模拟数据库表中的节点集合
  const createMockDatabase = () => {
    let nodes = [
      { id: 'vol-1', project_id: 'proj-1', parent_id: null, title: '第一卷 启程', level: 'volume', sort_order: 0, word_count: 0 },
      { id: 'chap-1', project_id: 'proj-1', parent_id: 'vol-1', title: '第一章 初见', level: 'chapter', sort_order: 0, word_count: 2000 },
      { id: 'chap-2', project_id: 'proj-1', parent_id: 'vol-1', title: '第二章 试炼', level: 'chapter', sort_order: 1, word_count: 3500 },
      { id: 'vol-2', project_id: 'proj-1', parent_id: null, title: '第二卷 征途', level: 'volume', sort_order: 1, word_count: 0 },
      { id: 'chap-3', project_id: 'proj-1', parent_id: 'vol-2', title: '第三章 别离', level: 'chapter', sort_order: 0, word_count: 1800 },
      { id: 'chap-independent', project_id: 'proj-1', parent_id: null, title: '序章 远古', level: 'chapter', sort_order: 2, word_count: 1000 },
    ];

    // 模拟递归获取子孙节点 ID
    const getDescendantNodeIds = (targetId: string): string[] => {
      const result: string[] = [targetId];
      const findChildren = (parentId: string) => {
        const children = nodes.filter((n) => n.parent_id === parentId);
        for (const c of children) {
          result.push(c.id);
          findChildren(c.id);
        }
      };
      findChildren(targetId);
      return result;
    };

    // 模拟 OUTLINE_DELETE_NODE 处理过程
    const deleteNodeCascade = (nodeId: string, deleteBlocksFn: (nodeId: string) => void) => {
      const allIds = getDescendantNodeIds(nodeId);
      for (const id of allIds) {
        deleteBlocksFn(id);
      }
      // 数据库删除节点
      nodes = nodes.filter((n) => !allIds.includes(n.id));
      return { success: true, deletedIds: allIds };
    };

    // 模拟构建大纲树
    const loadOutline = (): OutlineNode[] => {
      const nodeMap = new Map<string, OutlineNode>();
      nodes.forEach((n) => {
        nodeMap.set(n.id, {
          id: n.id,
          projectId: n.project_id,
          parentId: n.parent_id,
          title: n.title,
          level: n.level as any,
          order: n.sort_order,
          wordCount: n.word_count,
          childIds: [],
          children: [],
          status: 'draft',
          synopsis: '',
          contentBlockIds: [],
          characterIds: [],
          tags: [],
          notes: '',
          foreshadowing: [],
          createdAt: '',
          updatedAt: '',
        });
      });

      const roots: OutlineNode[] = [];
      nodes.forEach((n) => {
        const node = nodeMap.get(n.id)!;
        if (n.parent_id && nodeMap.has(n.parent_id)) {
          const parent = nodeMap.get(n.parent_id)!;
          parent.childIds.push(n.id);
          parent.children!.push(node);
        } else {
          roots.push(node);
        }
      });
      return roots;
    };

    return {
      getNodes: () => nodes,
      getDescendantNodeIds,
      deleteNodeCascade,
      loadOutline,
    };
  };

  it('分卷删除：必须正确递归识别分卷及其所有子章节，并级联清理正文 blocks 与节点', () => {
    const mockDb = createMockDatabase();
    const deletedBlockIds: string[] = [];
    const deleteBlocksFn = (id: string) => deletedBlockIds.push(id);

    const result = mockDb.deleteNodeCascade('vol-1', deleteBlocksFn);
    expect(result.success).toBe(true);

    // 验证待清理的节点与 block ID 包含卷及所有子章节
    expect(result.deletedIds).toEqual(['vol-1', 'chap-1', 'chap-2']);
    expect(deletedBlockIds).toEqual(['vol-1', 'chap-1', 'chap-2']);

    // 验证数据库剩余节点
    const remainingNodes = mockDb.getNodes();
    expect(remainingNodes.map((n) => n.id)).toEqual(['vol-2', 'chap-3', 'chap-independent']);

    // 验证重构后的大纲树：第一卷彻底消失，第二卷和独立章节完好
    const roots = mockDb.loadOutline();
    expect(roots).toHaveLength(2);
    expect(roots.map((r) => r.id)).toEqual(['vol-2', 'chap-independent']);
    expect(roots[0].children).toHaveLength(1);
    expect(roots[0].children![0].id).toBe('chap-3');
  });

  it('单章节删除：删除卷内章节仅影响该章节，其母卷及其余子章节完好保留', () => {
    const mockDb = createMockDatabase();
    const deletedBlockIds: string[] = [];

    const result = mockDb.deleteNodeCascade('chap-1', (id) => deletedBlockIds.push(id));
    expect(result.success).toBe(true);
    expect(result.deletedIds).toEqual(['chap-1']);
    expect(deletedBlockIds).toEqual(['chap-1']);

    const roots = mockDb.loadOutline();
    const vol1 = roots.find((r) => r.id === 'vol-1');
    expect(vol1).toBeDefined();
    expect(vol1?.children).toHaveLength(1);
    expect(vol1?.children![0].id).toBe('chap-2');
  });

  it('删除当前活跃节点或其母卷时，状态自适应平滑重置', () => {
    let activeNodeId: string | null = 'chap-1';
    let activeNode: OutlineNode | null = { id: 'chap-1', title: '第一章 初见' } as any;

    const findNodeInTree = (nodes: OutlineNode[], id: string): OutlineNode | null => {
      for (const node of nodes) {
        if (node.id === id) return node;
        if (node.children && node.children.length > 0) {
          const found = findNodeInTree(node.children, id);
          if (found) return found;
        }
      }
      return null;
    };

    // 模拟删除 vol-1 后的剩余树
    const remainingRoots: OutlineNode[] = [
      {
        id: 'vol-2',
        projectId: 'proj-1',
        parentId: null,
        title: '第二卷 征途',
        level: 'volume',
        order: 1,
        wordCount: 0,
        childIds: ['chap-3'],
        children: [
          {
            id: 'chap-3',
            projectId: 'proj-1',
            parentId: 'vol-2',
            title: '第三章 别离',
            level: 'chapter',
            order: 0,
            wordCount: 1800,
            childIds: [],
            status: 'draft',
            synopsis: '',
            contentBlockIds: [],
            characterIds: [],
            tags: [],
            notes: '',
            foreshadowing: [],
            createdAt: '',
            updatedAt: '',
          },
        ],
        status: 'draft',
        synopsis: '',
        contentBlockIds: [],
        characterIds: [],
        tags: [],
        notes: '',
        foreshadowing: [],
        createdAt: '',
        updatedAt: '',
      },
    ];

    // 执行状态更新
    if (!activeNodeId || !findNodeInTree(remainingRoots, activeNodeId)) {
      if (remainingRoots.length > 0) {
        const first = remainingRoots[0].children?.[0] || remainingRoots[0];
        activeNodeId = first.id;
        activeNode = first;
      } else {
        activeNodeId = null;
        activeNode = null;
      }
    }

    // 验证自动迁移至下一个可用章节
    expect(activeNodeId).toBe('chap-3');
    expect(activeNode?.title).toBe('第三章 别离');

    // 验证全部删空时的清理
    const emptyRoots: OutlineNode[] = [];
    if (!activeNodeId || !findNodeInTree(emptyRoots, activeNodeId)) {
      if (emptyRoots.length > 0) {
        const first = emptyRoots[0].children?.[0] || emptyRoots[0];
        activeNodeId = first.id;
        activeNode = first;
      } else {
        activeNodeId = null;
        activeNode = null;
      }
    }

    expect(activeNodeId).toBeNull();
    expect(activeNode).toBeNull();
  });

  it('分卷字数统计应为其名下子章节字数之和', () => {
    const volumeWithChapters: OutlineNode = {
      id: 'vol-1',
      projectId: 'proj-1',
      parentId: null,
      title: '第一卷',
      level: 'volume',
      order: 0,
      wordCount: 0,
      childIds: ['c1', 'c2'],
      children: [
        { id: 'c1', wordCount: 2500, level: 'chapter' } as any,
        { id: 'c2', wordCount: 3500, level: 'chapter' } as any,
      ],
      status: 'draft',
      synopsis: '',
      contentBlockIds: [],
      characterIds: [],
      tags: [],
      notes: '',
      foreshadowing: [],
      createdAt: '',
      updatedAt: '',
    };

    const isVolume = volumeWithChapters.level === 'volume';
    const displayWords = isVolume
      ? (volumeWithChapters.children?.reduce((acc, c) => acc + (c.wordCount || 0), 0) || volumeWithChapters.wordCount || 0)
      : (volumeWithChapters.wordCount || 0);

    expect(displayWords).toBe(6000);
  });

  it('默认软删除到回收站：标记 deleted_at 且完整保留正文 blocks 磁盘文件，大纲树自动隐藏', () => {
    let mockNodes = [
      { id: 'v1', parentId: null, title: '第一卷', deletedAt: null },
      { id: 'c1', parentId: 'v1', title: '第一章', deletedAt: null },
      { id: 'c2', parentId: 'v1', title: '第二章', deletedAt: null },
      { id: 'v2', parentId: null, title: '第二卷', deletedAt: null },
    ];
    const deletedBlockIds: string[] = [];
    const deleteBlocksFn = (id: string) => deletedBlockIds.push(id);

    // 默认软删除 v1：递归将其及所有子节点标记 deletedAt，但不调用 deleteBlocksFn
    const trashNodeCascade = (targetId: string) => {
      const allIds = [targetId];
      const findDescendants = (pid: string) => {
        for (const n of mockNodes) {
          if (n.parentId === pid) {
            allIds.push(n.id);
            findDescendants(n.id);
          }
        }
      };
      findDescendants(targetId);
      const now = new Date().toISOString();
      mockNodes = mockNodes.map((n) =>
        allIds.includes(n.id) ? { ...n, deletedAt: now } : n
      );
      return { success: true, count: allIds.length };
    };

    const res = trashNodeCascade('v1');
    expect(res.success).toBe(true);
    expect(res.count).toBe(3);

    // 验证正文 blocks 文件原样保留，未被清理
    expect(deletedBlockIds).toHaveLength(0);

    // 验证数据库中节点记录依然存在，仅打上 deletedAt 时间戳
    const trashed = mockNodes.filter((n) => n.deletedAt !== null);
    expect(trashed.map((n) => n.id)).toEqual(['v1', 'c1', 'c2']);

    // 验证活跃大纲树已自动过滤已删节点
    const activeNodes = mockNodes.filter((n) => n.deletedAt === null);
    expect(activeNodes.map((n) => n.id)).toEqual(['v2']);
  });

  it('回收站恢复：清除 deleted_at 标记；若恢复子章节时其母卷也在回收站，连带恢复母卷防孤儿', () => {
    let mockNodes = [
      { id: 'v1', parentId: null, title: '第一卷', deletedAt: '2026-09-21T00:00:00.000Z' },
      { id: 'c1', parentId: 'v1', title: '第一章', deletedAt: '2026-09-21T00:00:00.000Z' },
      { id: 'c2', parentId: 'v1', title: '第二章', deletedAt: '2026-09-21T00:00:00.000Z' },
    ];

    // 从回收站仅恢复 c1 章节
    const restoreNode = (targetId: string) => {
      const target = mockNodes.find((n) => n.id === targetId);
      if (!target) return;
      const restoreIds = [targetId];
      // 检查母卷是否也在回收站
      if (target.parentId) {
        const parent = mockNodes.find((n) => n.id === target.parentId);
        if (parent && parent.deletedAt) {
          restoreIds.push(parent.id);
        }
      }
      mockNodes = mockNodes.map((n) =>
        restoreIds.includes(n.id) ? { ...n, deletedAt: null } : n
      );
    };

    restoreNode('c1');

    // 验证 c1 与其母卷 v1 均恢复为活跃状态，c2 依然在回收站
    const active = mockNodes.filter((n) => n.deletedAt === null);
    expect(active.map((n) => n.id)).toEqual(['v1', 'c1']);
    const trashed = mockNodes.filter((n) => n.deletedAt !== null);
    expect(trashed.map((n) => n.id)).toEqual(['c2']);
  });

  it('回收站彻底删除：永久清除数据库记录并物理抹除磁盘正文 blocks', () => {
    let mockNodes = [
      { id: 'v1', parentId: null, title: '第一卷', deletedAt: '2026-09-21T00:00:00.000Z' },
      { id: 'c1', parentId: 'v1', title: '第一章', deletedAt: '2026-09-21T00:00:00.000Z' },
      { id: 'v2', parentId: null, title: '第二卷', deletedAt: null },
    ];
    const deletedBlockIds: string[] = [];
    const deleteBlocksFn = (id: string) => deletedBlockIds.push(id);

    const destroyNode = (targetId: string, cleanBlocks: (id: string) => void) => {
      const allIds = [targetId];
      const findDescendants = (pid: string) => {
        for (const n of mockNodes) {
          if (n.parentId === pid) {
            allIds.push(n.id);
            findDescendants(n.id);
          }
        }
      };
      findDescendants(targetId);
      for (const id of allIds) {
        cleanBlocks(id);
      }
      mockNodes = mockNodes.filter((n) => !allIds.includes(n.id));
    };

    destroyNode('v1', deleteBlocksFn);

    // 验证磁盘 blocks 被彻底抹除
    expect(deletedBlockIds).toEqual(['v1', 'c1']);
    // 验证数据库记录彻底物理移除
    expect(mockNodes.map((n) => n.id)).toEqual(['v2']);
  });

  it('一键清空回收站：批量物理抹除所有已软删除节点及正文，活跃节点毫发无损', () => {
    let mockNodes = [
      { id: 'v1', parentId: null, title: '第一卷', deletedAt: '2026-09-21T00:00:00.000Z' },
      { id: 'c1', parentId: 'v1', title: '第一章', deletedAt: '2026-09-21T00:00:00.000Z' },
      { id: 'v2', parentId: null, title: '第二卷', deletedAt: null },
      { id: 'c2', parentId: 'v2', title: '第二章', deletedAt: null },
    ];
    const deletedBlockIds: string[] = [];

    const clearTrash = () => {
      const trashed = mockNodes.filter((n) => n.deletedAt !== null);
      for (const n of trashed) {
        deletedBlockIds.push(n.id);
      }
      mockNodes = mockNodes.filter((n) => n.deletedAt === null);
    };

    clearTrash();
    expect(deletedBlockIds).toEqual(['v1', 'c1']);
    expect(mockNodes.map((n) => n.id)).toEqual(['v2', 'c2']);
  });
});

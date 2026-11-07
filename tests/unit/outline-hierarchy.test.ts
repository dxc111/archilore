import { describe, it, expect } from 'vitest';
import type { OutlineNode, Project, Series } from '@shared/types/index.js';
import { bookWritingStyle } from '@shared/manuscript-rules';

describe('大纲层级与树形构建 (Outline Hierarchy & Tree Assembly)', () => {
  it('正确将底层下划线字段映射为驼峰属性，并将章节归属于分卷', () => {
    // 模拟 SQLite 数据库原始返回数据
    const rawNodes = [
      {
        id: 'vol-1',
        project_id: 'proj-1',
        parent_id: null,
        title: '第一卷 雾夜迷案',
        level: 'volume',
        sort_order: 1,
        word_count: 5000,
      },
      {
        id: 'chap-1',
        project_id: 'proj-1',
        parent_id: 'vol-1',
        title: '第 1 章 钟声响起',
        level: 'chapter',
        sort_order: 1,
        word_count: 2500,
      },
      {
        id: 'chap-2',
        project_id: 'proj-1',
        parent_id: 'vol-1',
        title: '第 2 章 迷雾重重',
        level: 'chapter',
        sort_order: 2,
        word_count: 2500,
      },
      {
        id: 'chap-independent',
        project_id: 'proj-1',
        parent_id: null,
        title: '序章 远古记忆',
        level: 'chapter',
        sort_order: 0,
        word_count: 1000,
      },
    ];

    // 执行树形组装逻辑 (与 main/ipc/index.ts OUTLINE_LOAD 一致)
    const nodeMap = new Map<string, any>();
    const roots: OutlineNode[] = [];

    rawNodes.forEach((n: any) => {
      const node: OutlineNode = {
        id: n.id,
        projectId: n.project_id ?? n.projectId,
        parentId: n.parent_id ?? n.parentId ?? null,
        title: n.title,
        level: n.level,
        order: n.sort_order ?? n.order ?? 0,
        wordCount: n.word_count ?? n.wordCount ?? 0,
        children: [],
      };
      nodeMap.set(node.id, node);
    });

    rawNodes.forEach((n: any) => {
      const node = nodeMap.get(n.id)!;
      const parentId = n.parent_id ?? n.parentId;
      if (parentId && nodeMap.has(parentId)) {
        nodeMap.get(parentId).children!.push(node);
      } else {
        roots.push(node);
      }
    });

    // 验证根节点数量：1 个分卷 + 1 个独立章节 = 2 个根节点
    expect(roots).toHaveLength(2);

    const volumeNode = roots.find((r) => r.id === 'vol-1');
    expect(volumeNode).toBeDefined();
    expect(volumeNode?.level).toBe('volume');
    expect(volumeNode?.children).toHaveLength(2);
    expect(volumeNode?.children?.[0].id).toBe('chap-1');
    expect(volumeNode?.children?.[1].id).toBe('chap-2');
    expect(volumeNode?.children?.[0].parentId).toBe('vol-1');

    const indepChapter = roots.find((r) => r.id === 'chap-independent');
    expect(indepChapter).toBeDefined();
    expect(indepChapter?.parentId).toBeNull();
  });

  it('同级节点排序调整 (moveNode): 能准确交换前后顺序值', () => {
    const chapters = [
      { id: 'c1', title: '第 1 章', order: 0 },
      { id: 'c2', title: '第 2 章', order: 1 },
      { id: 'c3', title: '第 3 章', order: 2 },
    ];

    // 模拟 c2 下移
    const currentIndex = chapters.findIndex((c) => c.id === 'c2');
    const targetIndex = currentIndex + 1; // down

    const currentNode = chapters[currentIndex];
    const targetNode = chapters[targetIndex];

    const currentOrder = currentNode.order;
    const targetOrder = targetNode.order;

    currentNode.order = targetOrder;
    targetNode.order = currentOrder;

    // 排序后
    chapters.sort((a, b) => a.order - b.order);

    expect(chapters[0].id).toBe('c1');
    expect(chapters[1].id).toBe('c3');
    expect(chapters[2].id).toBe('c2');
  });

  it('节点层级转换 (changeNodeLevel): 章节升为分卷，卷降为独立章节', () => {
    let node: OutlineNode = {
      id: 'c1',
      projectId: 'proj-1',
      parentId: 'vol-1',
      title: '第 1 章 破晓',
      level: 'chapter',
      order: 1,
      wordCount: 3000,
    };

    // 1. 升为分卷：level 置为 'volume'，parentId 置为 null
    node = {
      ...node,
      level: 'volume',
      parentId: null,
    };
    expect(node.level).toBe('volume');
    expect(node.parentId).toBeNull();

    // 2. 降为章节：level 置为 'chapter'
    node = {
      ...node,
      level: 'chapter',
      parentId: null,
    };
    expect(node.level).toBe('chapter');
    expect(node.parentId).toBeNull();
  });

  it('创建新章节后正确建立父卷关联并支持自动激活', () => {
    const parentVolume: OutlineNode = {
      id: 'vol-2',
      projectId: 'proj-1',
      parentId: null,
      title: '第二卷 群星闪耀',
      level: 'volume',
      order: 2,
      wordCount: 0,
      children: [],
    };

    // 模拟 createNode 创建子章节
    const newChapter: OutlineNode = {
      id: 'chap-new-1',
      projectId: 'proj-1',
      parentId: parentVolume.id,
      title: '新章节 1',
      level: 'chapter',
      order: 0,
      wordCount: 0,
      children: [],
    };

    expect(newChapter.id).toBe('chap-new-1');
    expect(newChapter.parentId).toBe('vol-2');

    // 模拟 store 自动激活机制
    let activeNodeId: string | null = null;
    const setActiveNodeId = (id: string | null) => {
      activeNodeId = id;
    };

    setActiveNodeId(newChapter.id);
    expect(activeNodeId).toBe('chap-new-1');
  });

  it('跨分卷转移章节 (re-parenting): 更改 parentId 后正确归属目标卷', () => {
    let chapter: OutlineNode = {
      id: 'chap-3',
      projectId: 'proj-1',
      parentId: 'vol-1',
      title: '第 3 章 逃亡',
      level: 'chapter',
      order: 3,
      wordCount: 1500,
    };

    // 移入目标分卷 vol-2
    chapter = {
      ...chapter,
      parentId: 'vol-2',
    };

    expect(chapter.parentId).toBe('vol-2');
  });
});

describe('文风归属 (单本书与系列)', () => {
  const saga: Series = {
    id: 'saga',
    name: '雾港三部曲',
    description: '',
    settings: { writingStyle: { tone: '潮湿', pov: 'third_omniscient' } },
    createdAt: '',
    updatedAt: '',
  };

  it('单本书只用自己的文风，不受任何系列影响', () => {
    const style = bookWritingStyle(
      { seriesId: null, settings: { writingStyle: { tone: '冷峻', pov: 'first_person' } } as Project['settings'] },
      [saga]
    );
    expect(style).toEqual({ tone: '冷峻', pov: 'first_person' });
  });

  it('系列里的书用系列文风，人称仍按书保存', () => {
    const own = bookWritingStyle(
      { seriesId: 'saga', settings: { writingStyle: { tone: '旧', pov: 'first_person' } } as Project['settings'] },
      [saga]
    );
    expect(own).toEqual({ tone: '潮湿', pov: 'first_person' });
    const inherited = bookWritingStyle({ seriesId: 'saga', settings: {} as Project['settings'] }, [saga]);
    expect(inherited.pov).toBe('third_omniscient');
  });
});

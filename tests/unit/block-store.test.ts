import { describe, it, expect, vi, beforeEach } from 'vitest';
import { rmSync, existsSync } from 'fs';

const TEST_DIR = '/tmp/archilore-block-test';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => TEST_DIR),
  },
}));

import { saveBlocks, loadBlocks } from '../../src/main/storage/block-store.js';
import type { ContentBlock } from '@shared/types/index.js';

describe('Block 分块文件存储引擎测试', () => {
  beforeEach(() => {
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it('能够持久化 ContentBlock 并准确统计字数与 SHA-256 哈希', () => {
    const projectId = 'proj_test_1';
    const nodeId = 'chap_test_1';

    const testBlocks: ContentBlock[] = [
      {
        id: 'b1',
        nodeId,
        type: 'heading',
        content: '第一章 雾夜钟楼',
        order: 0,
        wordCount: 0,
        hash: '',
        mentionedCharacterIds: [],
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'b2',
        nodeId,
        type: 'paragraph',
        content: '<p>蒸汽笛鸣划破浓夜，亚瑟正了正黄铜单片镜，走入深巷之中。</p>',
        order: 1,
        wordCount: 0,
        hash: '',
        mentionedCharacterIds: ['char_arthur'],
        updatedAt: new Date().toISOString(),
      },
    ];

    const saveResult = saveBlocks(projectId, nodeId, testBlocks);
    expect(saveResult.success).toBe(true);
    expect(saveResult.totalWordCount).toBeGreaterThan(10);
    expect(saveResult.hash).toHaveLength(16);

    // 重新加载验证
    const loadedBlocks = loadBlocks(projectId, nodeId);
    expect(loadedBlocks).toHaveLength(2);
    expect(loadedBlocks[0].content).toBe('第一章 雾夜钟楼');
    expect(loadedBlocks[1].mentionedCharacterIds).toContain('char_arthur');
  });

  it('读取不存在的节点时应优雅返回空数组', () => {
    const loaded = loadBlocks('proj_none', 'chap_none');
    expect(loaded).toEqual([]);
  });
});

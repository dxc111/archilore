import { describe, it, expect, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/archilore-branding-test'),
  },
  safeStorage: {
    isEncryptionAvailable: vi.fn(() => false),
  },
}));

vi.mock('../../src/main/agent/llm-client.js', () => ({
  getPiModels: vi.fn(() => {
    throw new Error('LLM Offline');
  }),
  resolvePiModel: vi.fn(),
  getProviderCallAuth: vi.fn(() => ({})),
}));

import {
  executeGenerateBranding,
  executeGenerateChapterTitles,
} from '../../src/main/agent/branding-generator.js';

describe('作品名与简介智能生成引擎 (Branding Generator)', () => {
  it('在无网或未配置 API Key 时能稳定触发高质量离线兜底推演', async () => {
    const result = await executeGenerateBranding({
      idea: '现代少年穿越修仙世界靠科技造火箭飞升',
      genre: '仙侠科技',
      currentName: '星穹之剑',
    });

    expect(result).toBeDefined();
    expect(result.candidates).toBeDefined();
    expect(result.candidates.length).toBeGreaterThanOrEqual(4);

    // 检查字段完备性
    result.candidates.forEach((cand) => {
      expect(cand.id).toBeTruthy();
      expect(cand.title).toBeTruthy();
      expect(cand.logline).toBeTruthy();
      expect(cand.synopsis).toBeTruthy();
      expect(cand.style).toBeTruthy();
      expect(cand.tags).toBeInstanceOf(Array);
      expect(cand.tags.length).toBeGreaterThan(0);
    });

    const styles = result.candidates.map((c) => c.style);
    expect(styles).toContain('爆款爽感流');
    expect(styles).toContain('史诗正剧流');
    expect(styles).toContain('悬疑隐秘流');
    expect(styles).toContain('脑洞反差流');
  });

  it('书名能动态吸收用户传入的当前作品名或题材种子', async () => {
    const result = await executeGenerateBranding({
      currentName: '深空彼岸的调查员',
      genre: '克苏鲁悬疑',
    });

    expect(result.candidates[0].title).toContain('深空彼岸的调查员');
    expect(result.candidates[0].tags).toContain('克苏鲁悬疑');
  });
});

describe('章节标题智能推演引擎 (Chapter Titles Generator)', () => {
  it('能够基于正文关键词与前缀生成 5 大流派章节名', async () => {
    const result = await executeGenerateChapterTitles({
      currentTitle: '第三章',
      chapterText:
        '林寻拔出腰间长剑，夜雨淋湿了青石板，长街两头黑影密布，雷声滚滚，杀机骤现。',
      bookName: '仙武纪元',
      volumeTitle: '第一卷 初入江湖',
    });

    expect(result).toBeDefined();
    expect(result.candidates).toBeDefined();
    expect(result.candidates.length).toBe(5);

    // 检查前缀保留与结构
    result.candidates.forEach((cand) => {
      expect(cand.id).toBeTruthy();
      expect(cand.title).toContain('第三章');
      expect(cand.style).toBeTruthy();
      expect(cand.rationale).toBeTruthy();
    });

    const styles = result.candidates.map((c) => c.style);
    expect(styles).toContain('四字对仗');
    expect(styles).toContain('戏剧冲突');
    expect(styles).toContain('悬念留钩');
    expect(styles).toContain('动作场面');
    expect(styles).toContain('诗意意象');
  });

  it('未提供章节序号前缀时能优雅输出纯标题', async () => {
    const result = await executeGenerateChapterTitles({
      currentTitle: '风起云涌',
      chapterText: '风雪漫天，刀光如电。',
    });

    expect(result.candidates.length).toBe(5);
    expect(result.candidates[0].title).not.toContain('undefined');
    expect(result.candidates[0].title.length).toBeGreaterThan(2);
  });
});

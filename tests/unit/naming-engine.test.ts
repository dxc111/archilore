// ============================================================================
// Archilore — 单元测试：宇宙万物灵感起名工坊底层引擎 (Naming Forge)
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { executeGenerateNames } from '../../src/main/agent/tools/naming-engine.js';

// 纯内存 Mock 数据库
const mockDbState = {
  characters: new Map<string, any>(),
  locations: new Map<string, any>(),
};

vi.mock('../../src/main/storage/database.js', () => {
  return {
    schema: {
      characters: { id: 'id', projectId: 'project_id', name: 'name', aliases: 'aliases' },
      locations: { id: 'id', projectId: 'project_id', name: 'name' },
    },
    getDrizzleDb: () => ({
      query: {
        characters: {
          findMany: vi.fn(() => ({
            sync: () => Array.from(mockDbState.characters.values()),
          })),
        },
        locations: {
          findMany: vi.fn(() => ({
            sync: () => Array.from(mockDbState.locations.values()),
          })),
        },
      },
    }),
  };
});

// Mock LLM client to trigger local heuristics
vi.mock('../../src/main/agent/llm-client.js', () => ({
  getPiModels: vi.fn(),
  resolvePiModel: vi.fn(),
  getProviderCallAuth: vi.fn(() => null), // 无 API Key，强制走高质量启发式词库
}));

describe('宇宙万物灵感起名工坊 (executeGenerateNames)', () => {
  beforeEach(() => {
    mockDbState.characters.clear();
    mockDbState.locations.clear();
  });

  it('角色人名推演：能够生成符合意境的候选，且支持指定姓氏', async () => {
    const result = await executeGenerateNames({
      category: 'character',
      count: 6,
      surname: '陆',
      gender: 'male',
      hint: '坚毅剑修',
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    expect(result.usedFallback).toBe(true);
    for (const c of result.candidates) {
      expect(c.category).toBe('character');
      expect(c.name.startsWith('陆')).toBe(true);
      expect(c.meaning).toBeTruthy();
      expect(c.tag).toBeTruthy();
    }
  });

  it('女性角色人名推演：生成具有清冷温婉特质的名字', async () => {
    const result = await executeGenerateNames({
      category: 'character',
      count: 5,
      gender: 'female',
      surname: '叶',
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of result.candidates) {
      expect(c.name.startsWith('叶')).toBe(true);
    }
  });

  it('场景空间推演：生成地貌与建筑场景名', async () => {
    const result = await executeGenerateNames({
      category: 'location',
      count: 6,
      hint: '常年雷暴',
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of result.candidates) {
      expect(c.category).toBe('location');
      expect(c.name.length).toBeGreaterThanOrEqual(2);
      expect(c.meaning).toBeTruthy();
    }
  });

  it('功法绝技推演：生成道门或魔修功法名', async () => {
    const result = await executeGenerateNames({
      category: 'technique',
      count: 5,
      element: '雷',
      tier: '天阶上品',
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of result.candidates) {
      expect(c.category).toBe('technique');
      expect(c.name).toMatch(/(诀|经|法|印|劲|策|典|录|解|卷|咒|功)/);
      expect(c.tag).toContain('雷');
    }
  });

  it('神兵法宝推演：生成兵刃与古宝名', async () => {
    const result = await executeGenerateNames({
      category: 'artifact',
      count: 5,
      tier: '上古至宝',
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of result.candidates) {
      expect(c.category).toBe('artifact');
      expect(c.meaning).toBeTruthy();
    }
  });

  it('宗门势力推演：生成派系与巨擘势力名', async () => {
    const result = await executeGenerateNames({
      category: 'faction',
      count: 5,
      hint: '名门正派',
    });

    expect(result.candidates.length).toBeGreaterThanOrEqual(1);
    for (const c of result.candidates) {
      expect(c.category).toBe('faction');
      expect(c.name).toMatch(/(宗|阁|门|商盟|古族|教|山庄|圣地|仙阙|皇朝|杀手楼|行会|院|盟|派|道庭)/);
    }
  });

  it('防重名消歧机制：自动避让数据库中已登记的角色与场景', async () => {
    // 登记已有角色 "陆沉舟"
    mockDbState.characters.set('c-1', {
      id: 'c-1',
      name: '陆沉舟',
      aliases: ['问真剑主'],
    });

    // 多次生成指定姓氏为“陆”的角色
    const result = await executeGenerateNames({
      category: 'character',
      count: 10,
      projectId: 'proj-1',
      surname: '陆',
    });

    expect(result.candidates.length).toBeGreaterThan(0);
    // 绝对不能包含 "陆沉舟" 和 "问真剑主"
    for (const c of result.candidates) {
      expect(c.name).not.toBe('陆沉舟');
      expect(c.name).not.toBe('问真剑主');
    }
  });
});

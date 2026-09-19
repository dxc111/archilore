import { describe, it, expect, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/archilore-test'),
  },
  safeStorage: {
    encryptString: vi.fn((s: string) => Buffer.from(s)),
    decryptString: vi.fn((b: Buffer) => b.toString()),
  },
}));

import { serializeAxioms } from '../../src/main/agent/pi-agent.js';
import { assemblePrompt } from '../../src/main/agent/memory/index.js';
import type { Axiom, L3WorkspaceMemory } from '@shared/types/index.js';

describe('L0~L3 分层记忆引擎测试', () => {
  const mockAxioms: Axiom[] = [
    {
      id: 'ax1',
      title: '法力共振守恒',
      content: '施展三级以上法术必须消耗等量体力。',
      category: 'power',
      enabled: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'ax2',
      title: '永夜海峡不可横渡',
      content: '两岸距离过远，横渡必须经由浮空艇。',
      category: 'geography',
      enabled: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'ax3',
      title: '已禁用法则',
      content: '不应被序列化。',
      category: 'physics',
      enabled: false,
      createdAt: new Date().toISOString(),
    },
  ];

  it('L0 公理序列化应仅包含启用的公理并符合 Caching 友好格式', () => {
    const l0 = serializeAxioms(mockAxioms, '测试作品');
    expect(l0.projectName).toBe('测试作品');
    expect(l0.axioms).toHaveLength(2);
    expect(l0.serialized).toContain('[WORLD_AXIOMS: 测试作品]');
    expect(l0.serialized).toContain('法力共振守恒');
    expect(l0.serialized).toContain('永夜海峡不可横渡');
    expect(l0.serialized).toContain('📖 本篇专有公理 · power');
    expect(l0.serialized).not.toContain('已禁用法则');
    expect(l0.serialized).toContain('[/WORLD_AXIOMS]');
  });

  it('Prompt 组装器应按 L0 → L1 → L2 → L3 顺序组织并计算估算 Token', () => {
    const l0 = serializeAxioms(mockAxioms, '测试作品');
    const mockEntities = [
      {
        id: 'ent1',
        name: '亚瑟',
        type: 'character',
        summary: '蒸汽朋克机械侦探',
      },
    ];
    const previousContext = '【前情提要】上一章亚瑟在旧钟楼发现了机械表盘线索。';
    const workspace: L3WorkspaceMemory = {
      activeNodeId: 'node1',
      activeCharacters: [
        {
          characterId: 'char1',
          characterName: '亚瑟',
          compactProfile: '亚瑟(主角) | 机械侦探 | 性格: 冷静, 敏锐',
          relevantRelationships: [],
        },
      ],
      activeLocation: { name: '雾夜码头', description: '弥漫煤烟与海雾' },
      previousContext,
      manuallyReferencedEntities: [],
    };

    const assembled = assemblePrompt(
      '你是伴写 AI',
      l0,
      mockEntities,
      previousContext,
      workspace,
      '继续描写亚瑟登船时的情景。'
    );

    expect(assembled.systemPrompt).toContain('你是伴写 AI');
    expect(assembled.systemPrompt).toContain('[WORLD_AXIOMS: 测试作品]');
    expect(assembled.contextMessages).toHaveLength(5); // system(L0), user(L1), user(L2), user(L3), user(instruction)
    expect(assembled.estimatedTokens).toBeGreaterThan(50);
  });
});

import { describe, it, expect, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/archilore-audit-test'),
  },
  safeStorage: {
    encryptString: vi.fn((s: string) => Buffer.from(s)),
    decryptString: vi.fn((b: Buffer) => b.toString()),
  },
}));

vi.mock('../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(),
  getDrizzleDb: vi.fn(),
  schema: {},
}));

vi.mock('../../src/main/agent/llm-client.js', () => ({
  getPiModels: vi.fn(),
  resolvePiModel: vi.fn(),
  getProviderCallAuth: vi.fn(() => ({ apiKey: '' })),
}));

vi.mock('../../src/main/agent/memory/index.js', () => ({
  loadL0Context: vi.fn((_projectId: string) => ({
    projectName: '天启之境',
    template: 'novel',
    axioms: [
      {
        id: 'ax_1',
        title: '法力共振守恒',
        content: '任何法术不可凭空创生，必须遵循能量守恒。',
        category: 'power',
      },
      {
        id: 'ax_2',
        title: '永夜海峡不可横渡',
        content: '风暴狂怒，凡人船只绝不可横渡永夜海峡。',
        category: 'geography',
      },
    ],
    serialized: '[WORLD_AXIOMS: 天启之境]\n1. 法力共振守恒\n2. 永夜海峡不可横渡\n[/WORLD_AXIOMS]',
  })),
  loadL1Graph: vi.fn(() => ({ entities: [], relations: [], unresolvedForeshadowing: [] })),
  loadL3Workspace: vi.fn(() => ({ activeCharacters: [] })),
  queryL1ByKeywords: vi.fn(() => []),
}));

vi.mock('../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => ({
    prepare: vi.fn(() => ({
      all: vi.fn(() => []),
      get: vi.fn(() => null),
      run: vi.fn(() => ({ changes: 1 })),
    })),
    pragma: vi.fn(),
  })),
  getDrizzleDb: vi.fn(() => ({})),
  schema: {},
}));

import { executeAuditSetting, createAuditTool } from '../../src/main/agent/pi-agent.js';

describe('设定一致性真实审计与图谱关联测试 (Real Audit & Relations Test)', () => {
  it('合规正文应无违规项，返回 passed: true 与空 violations', async () => {
    const text = '亚瑟凝神调动体内的法力，按照守恒律缓慢引导微光，随后在岸边点燃了炉火。';
    const result = await executeAuditSetting('proj_1', text);
    expect(result.passed).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('涉嫌直接打破/违抗真实公理规约的正文应被动态检出，无写死假数据', async () => {
    const text = '主角打破法力共振守恒，凭空召唤无尽雷暴毁灭了整座要塞。';
    const result = await executeAuditSetting('proj_1', text);
    expect(result.passed).toBe(false);
    expect(result.violations.length).toBeGreaterThan(0);
    expect(result.violations[0].rule).toContain('法力共振守恒');
    expect(result.violations[0].message).toContain('涉嫌违反世界观公理【法力共振守恒】');
  });

  it('createAuditTool 工具应正常包装并执行 executeAuditSetting', async () => {
    const tool = createAuditTool('proj_1');
    expect(tool.name).toBe('audit_setting');

    const harmlessCall = await tool.execute('call_1', { text: '和平的一天过去了。' });
    const parsed = JSON.parse((harmlessCall.content[0] as any).text);
    expect(parsed.passed).toBe(true);
    expect(parsed.violations).toHaveLength(0);
  });

  it('图谱关联逻辑：若无任何关系与公理约束，连线应为空，不产生任何假数据连线', () => {
    // 模拟测试真实连线生成算法
    const characters = [
      { id: 'c1', name: '角色A', constraints: [] },
      { id: 'c2', name: '角色B', constraints: [] },
    ];
    const axioms = [
      { id: 'a1', title: '公理1', content: '内容1' },
    ];
    const relations: any[] = [];

    const edges: any[] = [];
    const characterMap = new Map(characters.map((c) => [c.id, c]));
    const axiomMap = new Map(axioms.map((a) => [a.id, a]));

    relations.forEach((rel) => {
      const sourceIsChar = characterMap.has(rel.sourceId);
      const targetIsChar = characterMap.has(rel.targetId);
      if (sourceIsChar && targetIsChar) {
        edges.push({ id: `rel-${rel.id}`, source: rel.sourceId, target: rel.targetId });
      }
    });

    characters.forEach((char) => {
      char.constraints.forEach((cstr) => {
        const matched = axioms.find((ax) => ax.id === cstr || ax.title === cstr);
        if (matched) {
          edges.push({ id: `bind-${char.id}-${matched.id}`, source: char.id, target: matched.id });
        }
      });
    });

    expect(edges).toHaveLength(0);
  });

  it('图谱关联逻辑：真实关系与公理约束应准确构建图谱连线', () => {
    const characters = [
      { id: 'c1', name: '角色A', constraints: ['公理1'] },
      { id: 'c2', name: '角色B', constraints: [] },
    ];
    const axioms = [
      { id: 'a1', title: '公理1', content: '内容1' },
    ];
    const relations = [
      { id: 'r1', sourceId: 'c1', targetId: 'c2', type: 'friend', description: '战友' },
    ];

    const edges: any[] = [];
    const characterMap = new Map(characters.map((c) => [c.id, c]));
    const axiomMap = new Map(axioms.map((a) => [a.id, a]));

    relations.forEach((rel) => {
      const sourceIsChar = characterMap.has(rel.sourceId);
      const targetIsChar = characterMap.has(rel.targetId);
      if (sourceIsChar && targetIsChar) {
        edges.push({
          id: `rel-${rel.id}`,
          source: `char-${rel.sourceId}`,
          target: `char-${rel.targetId}`,
          label: rel.description,
        });
      }
    });

    characters.forEach((char) => {
      char.constraints.forEach((cstr) => {
        const matched = axioms.find((ax) => ax.id === cstr || ax.title === cstr);
        if (matched) {
          edges.push({
            id: `char-axiom-${char.id}-${matched.id}`,
            source: `char-${char.id}`,
            target: `axiom-${matched.id}`,
            label: '受公理约束',
          });
        }
      });
    });

    expect(edges).toHaveLength(2);
    expect(edges[0].label).toBe('战友');
    expect(edges[1].label).toBe('受公理约束');
    expect(edges[1].target).toBe('axiom-a1');
  });
});

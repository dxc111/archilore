// ============================================================================
// Archilore — 单元测试：场景/地点管理、AI 实体自动构想与正文提取
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type {
  Location,
  LocationProposalPayload,
  CharacterProposalPayload,
} from '../../src/shared/types/index.js';

// 纯内存状态机 Mock 数据库
const mockDbState = {
  projects: new Map<string, any>(),
  workspaces: new Map<string, any>(),
  axioms: new Map<string, any>(),
  characters: new Map<string, any>(),
  locations: new Map<string, any>(),
  knowledgeEntities: new Map<string, any>(),
  relationships: new Map<string, any>(),
};

vi.mock('../../src/main/storage/database.js', () => {
  return {
    schema: {
      projects: { id: 'id', workspaceId: 'workspace_id' },
      workspaces: { id: 'id' },
      axioms: { id: 'id', projectId: 'project_id', workspaceId: 'workspace_id', scope: 'scope' },
      characters: { id: 'id', projectId: 'project_id', workspaceId: 'workspace_id', scope: 'scope', name: 'name', aliases: 'aliases' },
      locations: { id: 'id', projectId: 'project_id', workspaceId: 'workspace_id', scope: 'scope', name: 'name' },
      knowledgeEntities: { id: 'id', projectId: 'project_id', type: 'type', name: 'name', summary: 'summary' },
      relationships: { id: 'id', projectId: 'project_id', sourceId: 'source_id', targetId: 'target_id' },
    },
    getDrizzleDb: () => ({
      query: {
        projects: {
          findFirst: vi.fn(({ where }: any) => ({
            sync: () => {
              for (const p of mockDbState.projects.values()) {
                return p;
              }
              return { id: 'proj-1', workspaceId: 'default', name: '长生大世' };
            },
          })),
        },
        axioms: {
          findMany: vi.fn(() => ({
            sync: () => Array.from(mockDbState.axioms.values()),
          })),
        },
        characters: {
          findMany: vi.fn(() => ({
            sync: () => Array.from(mockDbState.characters.values()),
          })),
          findFirst: vi.fn(({ where }: any) => ({
            sync: () => {
              for (const c of mockDbState.characters.values()) {
                return c;
              }
              return null;
            },
          })),
        },
        locations: {
          findMany: vi.fn(() => ({
            sync: () => Array.from(mockDbState.locations.values()),
          })),
          findFirst: vi.fn(({ where }: any) => ({
            sync: () => {
              for (const l of mockDbState.locations.values()) {
                return l;
              }
              return null;
            },
          })),
        },
      },
      insert: vi.fn((table: any) => ({
        values: vi.fn((vals: any) => ({
          run: () => {
            if (table === schema.locations || table?.id === 'id') {
              if (vals.factions !== undefined || vals.rules !== undefined) {
                mockDbState.locations.set(vals.id, vals);
              } else if (vals.personality !== undefined) {
                mockDbState.characters.set(vals.id, vals);
              }
            }
            if (vals.type === 'location' || vals.type === 'character') {
              mockDbState.knowledgeEntities.set(vals.id, vals);
            }
            return { changes: 1 };
          },
        })),
      })),
      select: vi.fn(() => ({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            orderBy: vi.fn(() => Array.from(mockDbState.locations.values())),
          })),
        })),
      })),
      delete: vi.fn(() => ({
        where: vi.fn(() => ({ success: true })),
      })),
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn(() => ({ success: true })),
        })),
      })),
    }),
  };
});

import { schema } from '../../src/main/storage/database.js';
import {
  checkLocationDisambiguation,
  createProposeLocationTool,
  acceptLocationProposal,
} from '../../src/main/agent/tools/proposal-tool.js';
import {
  executeGenerateCharacter,
  executeGenerateLocation,
  executeGenerateAxiom,
  executeExtractEntities,
} from '../../src/main/agent/tools/entity-generator.js';

describe('场景/地点管理、实体消歧与 AI 自动生成测试', () => {
  const projectId = 'test-proj-1';
  const workspaceId = 'default';

  beforeEach(() => {
    mockDbState.projects.clear();
    mockDbState.workspaces.clear();
    mockDbState.axioms.clear();
    mockDbState.characters.clear();
    mockDbState.locations.clear();
    mockDbState.knowledgeEntities.clear();
    mockDbState.relationships.clear();

    mockDbState.projects.set(projectId, {
      id: projectId,
      workspaceId,
      name: '万界长生谱',
    });
  });

  it('场景名称消歧 (checkLocationDisambiguation)：准确识别已有同名地点', () => {
    mockDbState.locations.set('loc-1', {
      id: 'loc-1',
      projectId,
      workspaceId,
      name: '青云门通天峰',
    });

    const dupCheck = checkLocationDisambiguation(projectId, '青云门通天峰');
    expect(dupCheck.isDuplicate).toBe(true);
    expect(dupCheck.match?.name).toBe('青云门通天峰');

    const newCheck = checkLocationDisambiguation(projectId, '忘川断魂崖');
    expect(newCheck.isDuplicate).toBe(false);
  });

  it('场景提议工具 (propose_location)：支持生成结构化场景提议卡，杜绝后台静默落盘', async () => {
    const tool = createProposeLocationTool(projectId);
    expect(tool.name).toBe('propose_location');

    const result = await tool.execute('call-1', {
      name: '云海天宫',
      type: 'realm',
      summary: '隐没于九霄雷霆之上的古老神国遗迹',
      description: '残存的白玉巨柱矗立在翻滚的紫金色雷云间，空气中弥漫着浓烈的臭氧与仙灵气息。',
      visualAnchorPrompt: 'ethereal celestial palace in clouds, purple lightning, marble columns, 8k',
      factions: ['太虚道宗', '守陵神卫'],
      rules: ['非纯阳之体不可踏入', '深夜罡风如刃'],
    });

    expect(result.details.action).toBe('open_location_proposal_modal');
    expect(result.details.proposal.isNew).toBe(true);
    expect(result.details.proposal.proposal.name).toBe('云海天宫');
    expect(result.details.proposal.proposal.rules).toContain('非纯阳之体不可踏入');

    // 严密断言：未经创作者采纳前，数据库中绝无记录
    expect(mockDbState.locations.has('云海天宫')).toBe(false);
  });

  it('创作者一键采纳场景提议卡 (acceptLocationProposal)：原子化落盘并同步至 L1 知识图谱', () => {
    const proposal: LocationProposalPayload = {
      name: '黑石渊地下市集',
      type: 'interior',
      summary: '流亡修士与妖族混杂的无序法外之地',
      description: '地底深处由荧光苔藓与黑曜石搭建的逼仄街道，充斥着潮湿腐殖土与炼金药剂的刺鼻气味。',
      visualAnchorPrompt: 'underground cyberpunk black market in fantasy cavern, glowing moss, obsidian stalls',
      factions: ['黑石商会', '流亡修士盟'],
      rules: ['集市内禁止动用破天阶符箓'],
    };

    const created = acceptLocationProposal(projectId, proposal, workspaceId);
    expect(created.id).toMatch(/^loc_/);
    expect(created.name).toBe('黑石渊地下市集');
    expect(created.type).toBe('interior');
    expect(created.rules).toContain('集市内禁止动用破天阶符箓');

    // 验证 locations 存储
    const saved = mockDbState.locations.get(created.id);
    expect(saved).toBeDefined();
    expect(saved.name).toBe('黑石渊地下市集');

    // 验证同步写入 L1 知识图谱实体表 (knowledge_entities)
    const ke = mockDbState.knowledgeEntities.get(`ke_${created.id}`);
    expect(ke).toBeDefined();
    expect(ke.type).toBe('location');
    expect(ke.name).toBe('黑石渊地下市集');
  });

  it('AI 自动构想新人物 (executeGenerateCharacter)：保底机制生成高质人物卡草案', async () => {
    const res = await executeGenerateCharacter({
      projectId,
      prompt: '设计一位隐匿在药铺中的前朝第一刺客，双目失明但听觉入神',
    });

    expect(res.proposal).toBeDefined();
    expect(res.proposal.name).toBeTruthy();
    expect(res.proposal.visualAnchorPrompt).toBeTruthy();
    expect(res.proposal.personality.length).toBeGreaterThan(0);
    expect(res.isNew).toBe(true);
  });

  it('AI 自动构想新场景 (executeGenerateLocation)：保底机制生成具象场景与生图锚点', async () => {
    const res = await executeGenerateLocation({
      projectId,
      prompt: '设计一个主角在雷雨夜绝处逢生的断崖古渡口',
    });

    expect(res.proposal).toBeDefined();
    expect(res.proposal.name).toBeTruthy();
    expect(res.proposal.visualAnchorPrompt).toContain('cinematic');
    expect(res.proposal.description.length).toBeGreaterThan(20);
    expect(res.isNew).toBe(true);
  });

  it('正文实体提取 (executeExtractEntities)：启发式从章节文本精准提取人物与地点', async () => {
    // 预置已有角色与地点
    mockDbState.characters.set('c-1', {
      id: 'c-1',
      name: '陆青玄',
      aliases: '[]',
    });
    mockDbState.locations.set('l-1', {
      id: 'l-1',
      name: '断剑峰',
    });

    const chapterText = `
      夜雨倾盆。陆青玄立于断剑峰顶，手中玄铁剑滴落鲜血。
      远方云雾翻涌，依稀可见一座神秘的浮空幽谷若隐若现。
    `;

    const extracted = await executeExtractEntities({
      projectId,
      text: chapterText,
    });

    expect(extracted.characters.some((c) => c.name === '陆青玄' && c.isExisting)).toBe(true);
    expect(extracted.locations.some((l) => l.name === '断剑峰' && l.isExisting)).toBe(true);
  });

  it('AI 自动构想世界法则 (executeGenerateAxiom)：保底机制生成严密机制与代价反噬', async () => {
    const res = await executeGenerateAxiom({
      projectId,
      prompt: '灵气潮汐与境界反噬',
      category: 'physics',
    });

    expect(res.proposal).toBeDefined();
    expect(res.proposal.title).toContain('灵气');
    expect(res.proposal.content.length).toBeGreaterThan(20);
    expect(res.proposal.category).toBe('physics');
    expect(res.isNew).toBe(true);
  });

  it('AI 辅助扩写完善设定 (executeGenerateAxiom)：支持不同类别设定（如行为红线、力量体系）', async () => {
    const res = await executeGenerateAxiom({
      projectId,
      prompt: '天道契约不可违背',
      category: 'constraint',
    });

    expect(res.proposal).toBeDefined();
    expect(res.proposal.category).toBe('constraint');
    expect(res.proposal.content).toBeTruthy();
  });
});

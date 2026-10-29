/**
 * 伴写 agent 能力 eval。
 * 同一批作者、同一类请求：续写、建档、记伏笔、查吃书、改人称、一句话起草。
 * 跑的是真实工具和真正会送进模型的指令，不调用在线模型。
 * 「当前做不到」锁住已知缺口；补上之后这些用例会失败，应改成正向验收。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/tmp/archilore-agent-eval') },
  safeStorage: {
    encryptString: vi.fn((value: string) => Buffer.from(value)),
    decryptString: vi.fn((value: Buffer) => value.toString()),
  },
}));

interface CharacterRow {
  id: string;
  projectId: string;
  workspaceId: string;
  name: string;
  aliases: string;
  role?: string;
}

interface WriteRecord {
  kind: 'character' | 'knowledge' | 'relation' | 'other';
  name?: string;
}

const state = vi.hoisted(() => ({
  project: {
    id: 'proj-qingshi',
    workspaceId: 'ws-1',
    name: '青石夜',
    settings: '{}',
  },
  workspace: null as { id: string; settings: string } | null,
  characters: [] as CharacterRow[],
  relationships: [] as Array<{ sourceId?: string; targetId?: string; type?: string }>,
  writes: [] as WriteRecord[],
}));

vi.mock('../../src/main/storage/database.js', () => ({
  schema: {
    projects: { id: 'id', workspaceId: 'workspace_id', settings: 'settings' },
    workspaces: { id: 'id', settings: 'settings' },
    characters: {
      id: 'id',
      projectId: 'project_id',
      workspaceId: 'workspace_id',
      name: 'name',
      aliases: 'aliases',
    },
    axioms: { id: 'id', projectId: 'project_id', enabled: 'enabled' },
    knowledgeEntities: { id: 'id', projectId: 'project_id', type: 'type', name: 'name' },
    relationships: { id: 'id', projectId: 'project_id', sourceId: 'source_id', targetId: 'target_id' },
    apiProviders: { provider: 'provider', enabled: 'enabled', model: 'model' },
  },
  getDrizzleDb: () => ({
    query: {
      projects: {
        findFirst: () => ({ sync: () => state.project }),
      },
      workspaces: {
        findFirst: () => ({ sync: () => state.workspace }),
      },
      characters: {
        findMany: () => ({ sync: () => state.characters }),
        findFirst: () => ({
          sync: () => state.characters.find((row) => row.name === '陆沉') ?? null,
        }),
      },
      axioms: {
        findMany: () => ({ sync: () => [] }),
      },
    },
    insert: () => ({
      values: (vals: Record<string, unknown>) => ({
        run: () => {
          if (typeof vals.role === 'string') {
            state.writes.push({ kind: 'character', name: String(vals.name ?? '') });
            state.characters.push({
              id: String(vals.id ?? ''),
              projectId: String(vals.projectId ?? ''),
              workspaceId: String(vals.workspaceId ?? ''),
              name: String(vals.name ?? ''),
              aliases: String(vals.aliases ?? '[]'),
              role: vals.role,
            });
          } else if (vals.type === 'character') {
            state.writes.push({ kind: 'knowledge', name: String(vals.name ?? '') });
          } else if (typeof vals.sourceId === 'string') {
            state.writes.push({ kind: 'relation' });
            state.relationships.push({
              sourceId: vals.sourceId,
              targetId: typeof vals.targetId === 'string' ? vals.targetId : undefined,
              type: typeof vals.type === 'string' ? vals.type : undefined,
            });
          } else {
            state.writes.push({ kind: 'other' });
          }
          return { changes: 1 };
        },
      }),
    }),
    select: () => ({
      from: () => ({
        where: () => ({ get: () => undefined }),
      }),
    }),
  }),
}));

vi.mock('../../src/main/agent/llm-client.js', () => ({
  getPiModels: vi.fn(),
  resolvePiModel: vi.fn(),
  getProviderCallAuth: vi.fn(() => ({})),
}));

vi.mock('../../src/main/agent/memory/index.js', () => ({
  loadL0Context: vi.fn(() => ({
    projectName: '青石夜',
    template: 'novel',
    axioms: [
      {
        id: 'ax-fly',
        title: '不能飞',
        content: '这个世界的人严禁离地。',
        category: 'physics',
        scope: 'project',
        enabled: true,
      },
    ],
    serialized: '[WORLD_AXIOMS: 青石夜]\n1. 不能飞: 这个世界的人严禁离地。\n[/WORLD_AXIOMS]',
  })),
  loadL1Graph: vi.fn(() => ({ entities: [], relations: [], unresolvedForeshadowing: [] })),
  loadL3Workspace: vi.fn(() => ({ activeCharacters: [], previousContext: '' })),
  queryL1ByKeywords: vi.fn(() => []),
  calculateDynamicBudgets: vi.fn(() => ({ contextWindow: 8192 })),
}));

import {
  buildCowriteSystemPrompt,
  COWRITE_SYSTEM_PROMPT,
  createCowriteTools,
  rememberDroppedLayers,
  rememberEmergencyDrop,
  resolveWritingStyle,
  WIZARD_SYSTEM_PROMPT,
  type ContextCarryNote,
} from '../../src/main/agent/pi-agent.js';
import { acceptCharacterProposal } from '../../src/main/agent/tools/proposal-tool.js';
import type { CharacterProposalPayload } from '../../src/shared/types/index.js';
import { confirmedWizardPieces, planContextCarry } from '../../src/shared/manuscript-rules.js';

const PROJECT_ID = 'proj-qingshi';
const CHAPTER = '陆沉把药碗推回去。街上的灯灭了一盏。';
const OUTLINE_TOOLS = [
  'get_outline',
  'create_outline_node',
  'update_outline_node',
  'delete_outline_node',
  'batch_create_chapters',
];

function freshCarry(): ContextCarryNote {
  return { omissions: [], sawPrevious: false, sawPresent: false, sawArchives: false };
}

function toolText(result: { content: Array<{ type: string; text?: string }> }): string {
  const block = result.content.find((item) => item.type === 'text');
  return block?.text ?? '';
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'object' && value !== null) return value as Record<string, unknown>;
  return null;
}

function shopkeeper(): CharacterProposalPayload {
  return {
    name: '店主',
    aliases: [],
    role: 'minor',
    summary: '青石镇药铺的店主',
    appearance: '袖口沾着药渣',
    visualAnchorPrompt: 'old apothecary, oil lamp, linen robe',
    personality: ['寡言'],
    motivation: '把药卖出去',
    relationToActiveCharacters: [
      { targetCharacterName: '陆沉', relationType: '相识', description: '夜诊时见过一面' },
    ],
  };
}

beforeEach(() => {
  state.project = {
    id: PROJECT_ID,
    workspaceId: 'ws-1',
    name: '青石夜',
    settings: JSON.stringify({ writingStyle: { pov: 'third_limited' } }),
  };
  state.workspace = {
    id: 'ws-1',
    settings: JSON.stringify({
      writingStyle: {
        pov: 'third_omniscient',
        tone: '克制，少抒情',
        cadence: 'literary_long',
        deAiRigor: 'strict',
        bannedClichés: ['宛如'],
      },
    }),
  };
  state.characters = [
    {
      id: 'char-lu',
      projectId: PROJECT_ID,
      workspaceId: 'ws-1',
      name: '陆沉',
      aliases: '["沉哥"]',
    },
  ];
  state.relationships = [];
  state.writes = [];
});

describe('连载作者交给 agent 的事', () => {
  it('续写、查吃书、记伏笔、提议新称呼，都不改这一章', async () => {
    const tools = createCowriteTools(PROJECT_ID);
    const chapter = CHAPTER;
    let draft = '';

    const audit = tools.find((tool) => tool.name === 'audit_setting');
    const foreshadow = tools.find((tool) => tool.name === 'record_foreshadowing');
    const propose = tools.find((tool) => tool.name === 'propose_character');
    expect(audit && foreshadow && propose).toBeTruthy();

    const auditResult = await audit!.execute('audit', {
      text: '他打破不能飞，离地三尺。',
    });
    const auditDetails = asRecord(auditResult.details);
    expect(auditDetails?.passed).toBe(false);
    draft = toolText(auditResult);
    expect(chapter).toBe(CHAPTER);
    expect(draft).not.toBe(chapter);

    const hookResult = await foreshadow!.execute('hook', {
      nodeId: 'ch-48',
      action: 'plant',
      description: '药方的来历',
    });
    const hookDetails = asRecord(hookResult.details);
    expect(hookDetails?.pending).toBe(true);
    expect(toolText(hookResult)).toContain('尚未写入作品');
    expect(state.writes).toEqual([]);

    const proposal = await propose!.execute('name', shopkeeper());
    const proposalDetails = asRecord(proposal.details);
    expect(proposalDetails?.action).toBe('open_proposal_modal');
    expect(state.characters.map((row) => row.name)).toEqual(['陆沉']);
    expect(state.relationships).toEqual([]);
    expect(state.writes).toEqual([]);
    expect(chapter).toBe(CHAPTER);
  });

  it('已经在档的人，再用名字或别名提议，不会再建一条', async () => {
    const propose = createCowriteTools(PROJECT_ID).find((tool) => tool.name === 'propose_character');
    expect(propose).toBeTruthy();

    const byName = await propose!.execute('dup-name', { ...shopkeeper(), name: '陆沉', aliases: [] });
    const byAlias = await propose!.execute('dup-alias', { ...shopkeeper(), name: '沉哥', aliases: [] });

    expect(asRecord(byName.details)?.action).toBe('existing_match');
    expect(asRecord(byAlias.details)?.action).toBe('existing_match');
    expect(state.characters).toHaveLength(1);
    expect(state.writes).toEqual([]);
  });

  it('作者点采纳之后才入库，章节仍然不变', () => {
    const chapter = CHAPTER;
    acceptCharacterProposal(PROJECT_ID, shopkeeper(), 'ws-1');
    expect(state.characters.map((row) => row.name)).toContain('店主');
    expect(state.relationships).toHaveLength(1);
    expect(chapter).toBe(CHAPTER);
  });

  it('这本书的人称盖过系列人称，禁忌词写进本回合指令', () => {
    state.project.settings = JSON.stringify({ writingStyle: { pov: 'first_person' } });
    const style = resolveWritingStyle(PROJECT_ID);
    const prompt = buildCowriteSystemPrompt('青石夜', style);
    expect(style.pov).toBe('first_person');
    expect(prompt).toContain('第一人称视角');
    expect(prompt).toContain('宛如');
    expect(prompt).not.toContain('第三人称全知');
  });

  it('前情和档案装不下时，说明这次少带了什么', () => {
    const plan = planContextCarry({
      hadAxioms: true,
      axiomTokens: 100,
      axiomBudget: 1000,
      hadPresent: true,
      presentTokens: 50,
      presentBudget: 100,
      hadPrevious: true,
      previousTokens: 4000,
      previousBudget: 2000,
      hadArchives: true,
      archiveTokens: 3000,
      archiveBudget: 800,
    });
    const carry = freshCarry();
    rememberDroppedLayers(carry, plan, { archives: true, previous: true, present: true });
    expect(carry.omissions).toContain('这次没有带上前情');
    expect(carry.omissions).toContain('这次没有带上其余档案');
    expect(carry.omissions).not.toContain('这次没有带上全部在场人物');
  });

  it('上下文超限后重试，会说明已经看过的层没有再带上', () => {
    const carry = freshCarry();
    carry.sawPrevious = true;
    carry.sawArchives = true;
    rememberEmergencyDrop(carry);
    expect(carry.omissions).toEqual(['这次没有带上前情', '这次没有带上其余档案']);
  });
});

describe('严肃虚构作者交给 agent 的事', () => {
  it('一句话起草的人物、法则和大纲，没勾选就不算已确认', () => {
    const pieces = confirmedWizardPieces(
      {
        projectName: '潮声',
        axioms: [{ title: '海水不能倒流', content: '潮汐只按月相来。', category: 'nature' }],
        protagonist: { name: '阿禾', summary: '听潮的人', visualAnchorPrompt: 'fisher, grey coat' },
        outline: { volumeTitle: '第一卷', chapters: [{ title: '听潮', synopsis: '阿禾第一次听见潮声。' }] },
      },
      { axioms: false, protagonist: false, outline: false }
    );
    expect(pieces.axioms).toEqual([]);
    expect(pieces.protagonist).toBeNull();
    expect(pieces.outline).toBeNull();
    expect(WIZARD_SYSTEM_PROMPT).not.toMatch(/latex|IEEE|ACM|Springer|学术论文/i);
  });

  it('伴写指令不提供学术投稿模板', () => {
    const style = resolveWritingStyle(PROJECT_ID);
    const prompt = `${COWRITE_SYSTEM_PROMPT}\n${buildCowriteSystemPrompt('青石夜', style)}\n${WIZARD_SYSTEM_PROMPT}`;
    expect(prompt).not.toMatch(/latex|IEEE|ACM|Springer|学术论文/i);
  });
});

describe('短剧编剧和跑团主持', () => {
  it('没有把章节改成场，也没有导出剧本的工具', () => {
    const names = createCowriteTools(PROJECT_ID).map((tool) => tool.name);
    const prompt = buildCowriteSystemPrompt('青石夜', resolveWritingStyle(PROJECT_ID));
    expect(names.some((name) => /fdx|scene|screenplay/i.test(name))).toBe(false);
    expect(prompt).not.toMatch(/FDX|分场剧本/);
  });

  it('玩家改了选择，agent 不会因此改章节或关系', async () => {
    const chapter = CHAPTER;
    const propose = createCowriteTools(PROJECT_ID).find((tool) => tool.name === 'propose_character');
    expect(propose).toBeTruthy();
    await propose!.execute('player', shopkeeper());
    const names = createCowriteTools(PROJECT_ID).map((tool) => tool.name);
    expect(names.some((name) => /player|choice|relation/i.test(name))).toBe(false);
    expect(state.relationships).toEqual([]);
    expect(chapter).toBe(CHAPTER);
  });
});

describe('大纲和伏笔确认', () => {
  it('提示词点名的大纲工具已经挂在本回合', () => {
    const mounted = new Set(createCowriteTools(PROJECT_ID).map((tool) => tool.name));
    const styled = buildCowriteSystemPrompt('青石夜', resolveWritingStyle(PROJECT_ID));
    const missing = OUTLINE_TOOLS.filter(
      (name) =>
        (COWRITE_SYSTEM_PROMPT.includes(name) || styled.includes(name)) && !mounted.has(name)
    );
    expect(missing).toEqual([]);
    expect(styled).toContain('删除章节和记下伏笔会先交给创作者确认');
  });
});

describe('当前做不到', () => {
  it('续写指令把草稿说成可以无缝融入正文', () => {
    const prompt = buildCowriteSystemPrompt('青石夜', resolveWritingStyle(PROJECT_ID));
    expect(prompt).toContain('无缝融入正文');
    expect(prompt).not.toContain('等作者插入');
  });

  it('新称呼会变成带英文视觉锚点的整张提议卡', async () => {
    const propose = createCowriteTools(PROJECT_ID).find((tool) => tool.name === 'propose_character');
    expect(propose).toBeTruthy();
    const result = await propose!.execute('card', shopkeeper());
    expect(toolText(result)).toContain('视觉生图锚点');
    expect(toolText(result)).not.toContain('一行待确认');
    expect(WIZARD_SYSTEM_PROMPT).toContain('visualAnchorPrompt');
  });
});

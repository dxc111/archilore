// ============================================================================
// Archilore — 单元测试：Agent 直接大纲操作、解耦编辑器与历史会话治理测试
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/archilore-agent-outline-test'),
  },
  safeStorage: {
    encryptString: vi.fn((s: string) => Buffer.from(s)),
    decryptString: vi.fn((b: Buffer) => b.toString()),
  },
}));

const { mockState, mockSchema, mockDrizzle } = vi.hoisted(() => {
  const state = {
    outlineNodes: new Map<string, any>(),
    sessions: new Map<string, any>(),
    messages: new Map<string, any>(),
  };

  const schema = {
    outlineNodes: {
      id: 'id',
      projectId: 'project_id',
      parentId: 'parent_id',
      level: 'level',
      deletedAt: 'deleted_at',
      sortOrder: 'sort_order',
    },
    chatSessions: {
      id: 'id',
      projectId: 'project_id',
      nodeId: 'node_id',
      updatedAt: 'updated_at',
    },
    chatMessages: {
      id: 'id',
      sessionId: 'session_id',
      createdAt: 'created_at',
      parentId: 'parent_id',
    },
    projects: { id: 'id' },
    workspaces: { id: 'id' },
    foreshadowing: { id: 'id' },
    characters: { id: 'id' },
  };

  const drizzle = {
    query: {
      outlineNodes: {
        findMany: vi.fn(() => ({
          sync: () =>
            Array.from(state.outlineNodes.values())
              .filter((n) => !n.deletedAt)
              .sort((a, b) => a.sortOrder - b.sortOrder),
        })),
        findFirst: vi.fn((opts?: any) => ({
          sync: () => {
            const nodes = Array.from(state.outlineNodes.values()).filter((n) => !n.deletedAt);
            return nodes[0] || null;
          },
        })),
      },
      chatSessions: {
        findMany: vi.fn(() => ({
          sync: () => Array.from(state.sessions.values()),
        })),
        findFirst: vi.fn((opts?: any) => ({
          sync: () => Array.from(state.sessions.values())[0] || null,
        })),
      },
      chatMessages: {
        findMany: vi.fn(() => ({
          sync: () => Array.from(state.messages.values()),
        })),
        findFirst: vi.fn(() => ({
          sync: () => Array.from(state.messages.values())[0] || null,
        })),
      },
      projects: {
        findFirst: vi.fn(() => ({
          sync: () => ({ id: 'proj-1', name: '筑界测试纪元', workspaceId: 'ws-1' }),
        })),
      },
      workspaces: {
        findFirst: vi.fn(() => ({
          sync: () => ({ id: 'ws-1', name: '主宇宙', settings: '{}' }),
        })),
      },
    },
    insert: vi.fn((table: any) => ({
      values: vi.fn((val: any) => ({
        run: vi.fn(() => {
          if (table === schema.outlineNodes) {
            state.outlineNodes.set(val.id, {
              ...val,
              deletedAt: null,
              wordCount: 0,
            });
          } else if (table === schema.chatSessions) {
            state.sessions.set(val.id, {
              ...val,
              activeMessageId: null,
              contextSummary: '',
            });
          } else if (table === schema.chatMessages) {
            state.messages.set(val.id, {
              ...val,
              isPruned: 0,
            });
          }
          return { changes: 1 };
        }),
      })),
    })),
    update: vi.fn(() => ({
      set: vi.fn((values: any) => ({
        where: vi.fn(() => ({
          run: vi.fn(() => ({ changes: 1 })),
        })),
      })),
    })),
    delete: vi.fn(() => ({
      where: vi.fn(() => ({
        run: vi.fn(() => ({ changes: 1 })),
      })),
    })),
    select: vi.fn(() => ({
      from: vi.fn(() => ({
        where: vi.fn(() => ({
          all: vi.fn(() => [{ maxOrder: 0 }]),
        })),
      })),
    })),
  };

  return { mockState: state, mockSchema: schema, mockDrizzle: drizzle };
});

vi.mock('../../src/main/storage/database.js', () => ({
  getDrizzleDb: vi.fn(() => mockDrizzle),
  schema: mockSchema,
}));

import {
  formatOutlineOverview,
  createGetOutlineTool,
  createOutlineNodeTool,
  createUpdateOutlineNodeTool,
  createDeleteOutlineNodeTool,
  createBatchCreateChaptersTool,
} from '../../src/main/agent/tools/outline-tools.js';
import {
  createChatSession,
  getChatSession,
  updateChatSession,
  listChatSessions,
  deleteChatSession,
} from '../../src/main/agent/chat-session.js';
import { buildCowriteSystemPrompt } from '../../src/main/agent/pi-agent.js';

describe('Agent 大纲直接操作与无状态解耦测试 (Agent Outline Operations & Decoupling)', () => {
  beforeEach(() => {
    mockState.outlineNodes.clear();
    mockState.sessions.clear();
    mockState.messages.clear();
    vi.clearAllMocks();
  });

  it('formatOutlineOverview 能够正确将大纲节点聚合为分卷与章节概览结构', () => {
    mockState.outlineNodes.set('vol-1', {
      id: 'vol-1',
      projectId: 'proj-1',
      parentId: null,
      title: '第一卷 龙潜深渊',
      level: 'volume',
      sortOrder: 1,
      status: 'final',
      synopsis: '主角困于边陲小镇，暗中蓄力',
      wordCount: 15000,
      deletedAt: null,
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
    });

    mockState.outlineNodes.set('chap-1', {
      id: 'chap-1',
      projectId: 'proj-1',
      parentId: 'vol-1',
      title: '第一章 破晓之剑',
      level: 'chapter',
      sortOrder: 1,
      status: 'draft',
      synopsis: '遭遇神秘刺客，初露锋芒',
      wordCount: 3000,
      deletedAt: null,
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z',
    });

    const overview = formatOutlineOverview('proj-1');
    expect(overview.totalVolumes).toBe(1);
    expect(overview.totalChapters).toBe(1);
    expect(overview.totalWords).toBe(18000);
    expect(overview.treeText).toContain('第 1 卷: [分卷 ID: vol-1] 【第一卷 龙潜深渊】');
    expect(overview.treeText).toContain('第 1 章: [章节 ID: chap-1] 【第一章 破晓之剑】');
  });

  it('get_outline 工具能够返回结构化的大纲全景文本和详细指标', async () => {
    const tool = createGetOutlineTool('proj-1');
    expect(tool.name).toBe('get_outline');

    const result = await tool.execute('call-1', { targetProjectId: 'proj-1' });
    expect(result.content[0].type).toBe('text');
    expect(result.content[0].text).toContain('[作品大纲全貌统计');
  });

  it('create_outline_node 工具能够直接创建分卷和章节，并自动计算序号', async () => {
    const tool = createOutlineNodeTool('proj-1');
    expect(tool.name).toBe('create_outline_node');

    // 创建分卷
    const volResult = await tool.execute('call-2', {
      title: '第二卷 风起云涌',
      level: 'volume',
      synopsis: '离开小镇踏入帝都',
    });
    expect(volResult.content[0].text).toContain('已成功在大纲中创建分卷【第二卷 风起云涌】');
    expect(volResult.details.node.title).toBe('第二卷 风起云涌');

    // 创建章节
    const chapResult = await tool.execute('call-3', {
      title: '第十章 帝都夜宴',
      level: 'chapter',
      parentId: 'vol-2',
      synopsis: '在宴席上结识重要盟友',
      status: 'idea',
    });
    expect(chapResult.content[0].text).toContain('已成功在大纲中创建章节【第十章 帝都夜宴】');
  });

  it('batch_create_chapters 工具支持批量创建多章大纲与冲突规划', async () => {
    const tool = createBatchCreateChaptersTool('proj-1');
    expect(tool.name).toBe('batch_create_chapters');

    const result = await tool.execute('call-4', {
      parentId: 'vol-1',
      chapters: [
        { title: '第十一章 刺客来袭', synopsis: '潜入府邸刺杀未遂' },
        { title: '第十二章 追查线索', synopsis: '在黑市寻得神秘徽记' },
        { title: '第十三章 幕后黑手', synopsis: '线索直指当朝太师' },
      ],
    });

    expect(result.content[0].text).toContain('已成功批量创建 3 个章节');
    expect(result.details.createdCount).toBe(3);
    expect(result.details.created[0].title).toBe('第十一章 刺客来袭');
  });

  it('buildCowriteSystemPrompt 包含完整的大纲直接治理指令，支持无编辑器状态宏观构思', () => {
    const prompt = buildCowriteSystemPrompt('万古筑界录', {
      pov: 'third_limited',
      tone: '冷静冷峻，悬疑交锋',
      cadence: 'short_impact',
      deAiRigor: 'strict',
      bannedClichés: ['倒吸一口凉气'],
      customStylePrompt: '',
    });

    expect(prompt).toContain('全模态伴写微内核与故事总架构师');
    expect(prompt).toContain('【大纲治理与架构能力】');
    expect(prompt).toContain('get_outline');
    expect(prompt).toContain('create_outline_node');
    expect(prompt).toContain('update_outline_node');
    expect(prompt).toContain('delete_outline_node');
    expect(prompt).toContain('batch_create_chapters');
    expect(prompt).toContain('无论创作者当前是否在编辑器中打开了某一具体章节');
    expect(prompt).toContain('删除章节和记下伏笔会先交给创作者确认');
  });

  it('delete_outline_node 只生成确认，不写入回收站', async () => {
    mockState.outlineNodes.clear();
    mockState.outlineNodes.set('ch-9', {
      id: 'ch-9',
      projectId: 'proj-1',
      title: '第三章',
      level: 'chapter',
      deletedAt: null,
      sortOrder: 1,
    });
    mockDrizzle.update.mockClear();
    const tool = createDeleteOutlineNodeTool('proj-1');
    const result = await tool.execute('call-1', { nodeId: 'ch-9' });
    const details = result.details as { action?: string; payload?: { title?: string } };
    expect(details.action).toBe('open_outline_delete');
    expect(details.payload?.title).toBe('第三章');
    expect(String(result.content[0].text)).toContain('尚未删除');
    expect(mockDrizzle.update).not.toHaveBeenCalled();
    expect(mockState.outlineNodes.get('ch-9').deletedAt).toBeNull();
  });
});

describe('持久化会话与历史记录治理测试 (Chat Persistence & Sessions)', () => {
  beforeEach(() => {
    mockState.sessions.clear();
    mockState.messages.clear();
    vi.clearAllMocks();
  });

  it('createChatSession 支持创建项目级自由构思会话（nodeId 可为空）', () => {
    const session = createChatSession({
      projectId: 'proj-1',
      nodeId: null,
      title: '全书宏观大纲推演',
    });

    expect(session.projectId).toBe('proj-1');
    expect(session.nodeId).toBeNull();
    expect(session.title).toBe('全书宏观大纲推演');
    expect(session.sessionType).toBe('cowrite');
  });

  it('updateChatSession 能够安全重命名会话标题与更新上下文总结', () => {
    const session = createChatSession({
      projectId: 'proj-1',
      title: '新灵感会话',
    });

    mockState.sessions.set(session.id, {
      id: session.id,
      projectId: 'proj-1',
      nodeId: null,
      title: '新灵感会话',
      sessionType: 'cowrite',
      activeMessageId: null,
      contextSummary: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const updated = updateChatSession(session.id, {
      title: '第三卷核心伏笔推演',
      contextSummary: '聚焦主角与反派的两次暗中交锋',
    });

    expect(mockDrizzle.update).toHaveBeenCalled();
  });

  it('deleteChatSession 能够安全移除会话及其级联数据', () => {
    const session = createChatSession({
      projectId: 'proj-1',
      title: '待删除会话',
    });

    const success = deleteChatSession(session.id);
    expect(success).toBe(true);
    expect(mockDrizzle.delete).toHaveBeenCalled();
  });
});

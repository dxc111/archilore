// ============================================================================
// Archilore — 单元测试：AI Agent 会话历史治理、DAG分支与实体提议卡测试
// ============================================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/tmp/archilore-chat-mock'),
  },
  safeStorage: {
    encryptString: vi.fn((s: string) => Buffer.from(s)),
    decryptString: vi.fn((b: Buffer) => b.toString()),
  },
}));

// 内存模拟数据存储 (解决 Apple Silicon / x86 Node 混合环境下原生 better-sqlite3 架构不匹配问题)
interface MockSession {
  id: string;
  project_id: string;
  node_id: string | null;
  title: string;
  session_type: string;
  active_message_id: string | null;
  context_summary: string;
  created_at: string;
  updated_at: string;
}

interface MockMessage {
  id: string;
  session_id: string;
  parent_id: string | null;
  role: string;
  content: string;
  tool_calls: string | null;
  tool_call_id: string | null;
  tokens_count: number;
  is_pruned: number;
  metadata: string;
  created_at: string;
}

const mockDbState = {
  projects: new Map<string, any>(),
  outlineNodes: new Map<string, any>(),
  characters: new Map<string, any>(),
  relationships: new Map<string, any>(),
  knowledgeEntities: new Map<string, any>(),
  rollingSummaries: new Map<string, any>(),
  sessions: new Map<string, MockSession>(),
  messages: new Map<string, MockMessage>(),
};

const stmt = (impl: { run?: (...args: any[]) => any; get?: (...args: any[]) => any; all?: (...args: any[]) => any }) => ({
  run: impl.run || vi.fn(() => ({ changes: 1 })),
  get: impl.get || vi.fn(() => null),
  all: impl.all || vi.fn(() => []),
});

vi.mock('../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(() => ({
    prepare: vi.fn((sql: string) => {
      const q = sql.replace(/\s+/g, ' ').trim();

      // --- chat_sessions ---
      if (q.startsWith('INSERT INTO chat_sessions')) {
        return stmt({
          run: (id: string, projectId: string, nodeId: string | null, title: string, sessionType: string, createdAt: string, updatedAt: string) => {
            mockDbState.sessions.set(id, {
              id,
              project_id: projectId,
              node_id: nodeId,
              title,
              session_type: sessionType,
              active_message_id: null,
              context_summary: '',
              created_at: createdAt,
              updated_at: updatedAt,
            });
            return { changes: 1 };
          },
        });
      }

      if (q.startsWith('SELECT') && q.includes('FROM chat_sessions WHERE id = ?')) {
        return stmt({
          get: (id: string) => mockDbState.sessions.get(id) || null,
        });
      }

      if (q.includes('FROM chat_sessions') && q.includes('ORDER BY updated_at DESC')) {
        return stmt({
          all: (projectId: string, nodeId?: string) => {
            return Array.from(mockDbState.sessions.values()).filter(
              (sess) => sess.project_id === projectId && (!nodeId || sess.node_id === nodeId)
            );
          },
        });
      }

      if (q.startsWith('DELETE FROM chat_sessions WHERE id = ?')) {
        return stmt({
          run: (id: string) => {
            const existed = mockDbState.sessions.delete(id);
            for (const [mId, m] of mockDbState.messages.entries()) {
              if (m.session_id === id) mockDbState.messages.delete(mId);
            }
            return { changes: existed ? 1 : 0 };
          },
        });
      }

      if (q.includes('UPDATE chat_sessions') && q.includes('SET active_message_id = ?')) {
        return stmt({
          run: (activeMsgId: string, updatedAt: string, sessionId: string) => {
            const sess = mockDbState.sessions.get(sessionId);
            if (sess) {
              sess.active_message_id = activeMsgId;
              sess.updated_at = updatedAt;
            }
            return { changes: sess ? 1 : 0 };
          },
        });
      }

      if (q.includes('UPDATE chat_sessions') && q.includes('SET context_summary = ?')) {
        return stmt({
          run: (summary: string, updatedAt: string, sessionId: string) => {
            const sess = mockDbState.sessions.get(sessionId);
            if (sess) {
              sess.context_summary = summary;
              sess.updated_at = updatedAt;
            }
            return { changes: sess ? 1 : 0 };
          },
        });
      }

      // --- chat_messages ---
      if (q.startsWith('INSERT INTO chat_messages')) {
        return stmt({
          run: (
            id: string,
            sessionId: string,
            parentId: string | null,
            role: string,
            content: string,
            toolCalls: string | null,
            toolCallId: string | null,
            tokensCount: number,
            metadata: string,
            createdAt: string
          ) => {
            mockDbState.messages.set(id, {
              id,
              session_id: sessionId,
              parent_id: parentId,
              role,
              content,
              tool_calls: toolCalls,
              tool_call_id: toolCallId,
              tokens_count: tokensCount,
              is_pruned: 0,
              metadata,
              created_at: createdAt,
            });
            return { changes: 1 };
          },
        });
      }

      if (q.includes('SELECT id FROM chat_messages WHERE id = ? AND session_id = ?')) {
        return stmt({
          get: (id: string, sessionId: string) => {
            const m = mockDbState.messages.get(id);
            return m && m.session_id === sessionId ? { id: m.id } : null;
          },
        });
      }

      if (q.includes('SELECT * FROM chat_messages WHERE id = ? AND session_id = ?')) {
        return stmt({
          get: (id: string, sessionId: string) => {
            const m = mockDbState.messages.get(id);
            return m && m.session_id === sessionId ? m : null;
          },
        });
      }

      if (q.includes('FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC')) {
        return stmt({
          all: (sessionId: string) => {
            return Array.from(mockDbState.messages.values()).filter((m) => m.session_id === sessionId);
          },
        });
      }

      if (q.includes('UPDATE chat_messages SET content = ?') && q.includes('is_pruned = 1')) {
        return stmt({
          run: (content: string, tokens: number, id: string) => {
            const m = mockDbState.messages.get(id);
            if (m) {
              m.content = content;
              m.tokens_count = tokens;
              m.is_pruned = 1;
            }
            return { changes: m ? 1 : 0 };
          },
        });
      }

      // --- projects / characters / relationships ---
      if (q.includes('SELECT workspace_id FROM projects WHERE id = ?')) {
        return stmt({
          get: (id: string) => mockDbState.projects.get(id) || { workspace_id: 'default' },
        });
      }

      if (q.includes('SELECT id FROM characters WHERE project_id = ? AND name = ?')) {
        return stmt({
          get: (projectId: string, name: string) => {
            for (const char of mockDbState.characters.values()) {
              if (char.project_id === projectId && char.name === name) {
                return { id: char.id };
              }
            }
            return null;
          },
        });
      }

      if (q.includes('SELECT id, name, aliases FROM characters')) {
        return stmt({
          all: (_projectId: string, _workspaceId: string) => {
            return Array.from(mockDbState.characters.values());
          },
        });
      }

      if (q.startsWith('INSERT INTO characters')) {
        return stmt({
          run: (
            id: string,
            projectId: string,
            workspaceId: string,
            name: string,
            aliases: string,
            role: string,
            summary: string,
            appearance: string,
            visualAnchorPrompt: string,
            personality: string,
            backstory: string,
            motivation: string,
            weaknesses: string,
            abilities: string,
            constraints: string,
            createdAt: string,
            updatedAt: string
          ) => {
            mockDbState.characters.set(id, {
              id,
              project_id: projectId,
              workspace_id: workspaceId,
              name,
              aliases,
              role,
              summary,
              appearance,
              visual_anchor_prompt: visualAnchorPrompt,
              personality,
              backstory,
              motivation,
              weaknesses,
              abilities,
              constraints,
              created_at: createdAt,
              updated_at: updatedAt,
            });
            return { changes: 1 };
          },
        });
      }

      if (q.includes('SELECT * FROM characters WHERE id = ?')) {
        return stmt({
          get: (id: string) => mockDbState.characters.get(id) || null,
        });
      }

      if (q.includes('FROM characters WHERE project_id = ? AND name = ?')) {
        return stmt({
          get: (projectId: string, name: string) => {
            for (const char of mockDbState.characters.values()) {
              if (char.project_id === projectId && char.name === name) return { id: char.id };
            }
            return null;
          },
        });
      }

      if (q.startsWith('INSERT INTO relationships')) {
        return stmt({
          run: (id: string, projectId: string, sourceId: string, targetId: string, type: string, description: string) => {
            mockDbState.relationships.set(id, {
              id,
              project_id: projectId,
              source_id: sourceId,
              target_id: targetId,
              type,
              description,
            });
            return { changes: 1 };
          },
        });
      }

      if (q.includes('SELECT * FROM relationships WHERE source_id = ?')) {
        return stmt({
          get: (sourceId: string) => {
            for (const rel of mockDbState.relationships.values()) {
              if (rel.source_id === sourceId) return rel;
            }
            return null;
          },
        });
      }

      if (q.startsWith('INSERT INTO knowledge_entities')) {
        return stmt({
          run: (id: string, projectId: string, name: string, summary: string) => {
            mockDbState.knowledgeEntities.set(id, { id, project_id: projectId, type: 'character', name, summary });
            return { changes: 1 };
          },
        });
      }

      if (q.includes('SELECT * FROM knowledge_entities WHERE name = ?')) {
        return stmt({
          get: (name: string) => {
            for (const ke of mockDbState.knowledgeEntities.values()) {
              if (ke.name === name) return ke;
            }
            return null;
          },
        });
      }

      // --- outline_nodes & rolling_summaries ---
      if (q.includes('SELECT title, level FROM outline_nodes WHERE id = ?')) {
        return stmt({
          get: (id: string) => mockDbState.outlineNodes.get(id) || { title: '第一章：幽暗回声', level: 'chapter' },
        });
      }

      if (q.includes('UPDATE outline_nodes SET ai_summary = ?')) {
        return stmt({
          run: (aiSummary: string, updatedAt: string, id: string) => {
            const node = mockDbState.outlineNodes.get(id) || { id, title: '第一章：幽暗回声', level: 'chapter' };
            node.ai_summary = aiSummary;
            node.summary_updated_at = updatedAt;
            mockDbState.outlineNodes.set(id, node);
            return { changes: 1 };
          },
        });
      }

      if (q.includes('SELECT ai_summary FROM outline_nodes WHERE id = ?')) {
        return stmt({
          get: (id: string) => mockDbState.outlineNodes.get(id) || null,
        });
      }

      if (q.includes('INSERT INTO rolling_summaries')) {
        return stmt({
          run: (nodeId: string, projectId: string, nodeTitle: string, level: string, summary: string, keyEvents: string, charChanges: string, relChanges: string, now: string) => {
            mockDbState.rollingSummaries.set(nodeId, {
              node_id: nodeId,
              project_id: projectId,
              node_title: nodeTitle,
              level,
              summary,
              key_events: keyEvents,
              character_state_changes: charChanges,
              relationship_changes: relChanges,
              generated_at: now,
            });
            return { changes: 1 };
          },
        });
      }

      if (q.includes('SELECT summary FROM rolling_summaries WHERE node_id = ?')) {
        return stmt({
          get: (nodeId: string) => mockDbState.rollingSummaries.get(nodeId) || null,
        });
      }

      // 默认 fallback
      return stmt({});
    }),
    pragma: vi.fn(),
  })),
  getDrizzleDb: vi.fn(() => {
    const schemaCols = new Set([
      'id',
      'projectId',
      'project_id',
      'workspaceId',
      'workspace_id',
      'nodeId',
      'node_id',
      'sessionId',
      'session_id',
      'name',
      'title',
    ]);
    const extractParams = (chunk: any): string[] => {
      const vals: string[] = [];
      if (!chunk) return vals;
      if (chunk.constructor && chunk.constructor.name === 'StringChunk') return vals;
      if (typeof chunk === 'string' || typeof chunk === 'number') {
        const s = String(chunk);
        if (!schemaCols.has(s)) vals.push(s);
      } else if (Array.isArray(chunk.queryChunks)) {
        for (const c of chunk.queryChunks) {
          vals.push(...extractParams(c));
        }
      }
      return vals;
    };

    return {
      query: {
        projects: {
          findFirst: vi.fn(() => ({
            sync: vi.fn(() => ({ workspaceId: 'default' })),
          })),
        },
        characters: {
          findMany: vi.fn(() => ({
            sync: vi.fn(() =>
              Array.from(mockDbState.characters.values()).map((c) => ({
                id: c.id,
                name: c.name,
                aliases: typeof c.aliases === 'string' ? c.aliases : JSON.stringify(c.aliases || []),
              }))
            ),
          })),
          findFirst: vi.fn((opts?: any) => ({
            sync: vi.fn(() => {
              const params = extractParams(opts?.where);
              for (const c of mockDbState.characters.values()) {
                if (params.includes(c.name) || params.includes(c.id)) {
                  return { id: c.id, name: c.name };
                }
              }
              return null;
            }),
          })),
        },
        outlineNodes: {
          findFirst: vi.fn(() => Promise.resolve({ title: '第一章：幽暗回声', level: 'chapter' })),
        },
        chatSessions: {
          findFirst: vi.fn((opts?: any) => ({
            sync: vi.fn(() => {
              const params = extractParams(opts?.where);
              for (const p of params) {
                if (mockDbState.sessions.has(p)) {
                  const s = mockDbState.sessions.get(p)!;
                  return {
                    id: s.id,
                    projectId: s.project_id,
                    nodeId: s.node_id,
                    title: s.title,
                    sessionType: s.session_type,
                    activeMessageId: s.active_message_id,
                    contextSummary: s.context_summary,
                    createdAt: s.created_at,
                    updatedAt: s.updated_at,
                  };
                }
              }
              return null;
            }),
          })),
          findMany: vi.fn((opts?: any) => ({
            sync: vi.fn(() => {
              const params = extractParams(opts?.where);
              let list = Array.from(mockDbState.sessions.values());
              if (params.length > 0) {
                list = list.filter(
                  (s) => params.includes(s.project_id) || (s.node_id && params.includes(s.node_id))
                );
              }
              return list.map((s) => ({
                id: s.id,
                projectId: s.project_id,
                nodeId: s.node_id,
                title: s.title,
                sessionType: s.session_type,
                activeMessageId: s.active_message_id,
                contextSummary: s.context_summary,
                createdAt: s.created_at,
                updatedAt: s.updated_at,
              }));
            }),
          })),
        },
        chatMessages: {
          findFirst: vi.fn((opts?: any) => ({
            sync: vi.fn(() => {
              const params = extractParams(opts?.where);
              for (const p of params) {
                if (mockDbState.messages.has(p)) {
                  const m = mockDbState.messages.get(p)!;
                  return {
                    id: m.id,
                    sessionId: m.session_id,
                    parentId: m.parent_id,
                    role: m.role,
                    content: m.content,
                    toolCalls: m.tool_calls,
                    toolCallId: m.tool_call_id,
                    tokensCount: m.tokens_count,
                    isPruned: m.is_pruned,
                    metadata: m.metadata,
                    createdAt: m.created_at,
                  };
                }
              }
              return null;
            }),
          })),
          findMany: vi.fn((opts?: any) => ({
            sync: vi.fn(() => {
              const params = extractParams(opts?.where);
              let list = Array.from(mockDbState.messages.values());
              if (params.length > 0) {
                list = list.filter((m) => params.includes(m.session_id));
              }
              return list.map((m) => ({
                id: m.id,
                sessionId: m.session_id,
                parentId: m.parent_id,
                role: m.role,
                content: m.content,
                toolCalls: m.tool_calls,
                toolCallId: m.tool_call_id,
                tokensCount: m.tokens_count,
                isPruned: m.is_pruned,
                metadata: m.metadata,
                createdAt: m.created_at,
              }));
            }),
          })),
        },
      },
      insert: vi.fn(() => ({
        values: vi.fn((val: any) => ({
          onConflictDoUpdate: vi.fn(() => ({
            run: vi.fn(() => {
              if (val && val.nodeId) {
                mockDbState.rollingSummaries.set(val.nodeId, {
                  node_id: val.nodeId,
                  project_id: val.projectId,
                  node_title: val.nodeTitle,
                  level: val.level,
                  summary: val.summary,
                  key_events: val.keyEvents,
                  character_state_changes: val.characterStateChanges,
                  relationship_changes: val.relationshipChanges,
                  generated_at: val.generatedAt,
                });
              }
              return { changes: 1 };
            }),
          })),
          run: vi.fn(() => {
            if (val && val.sessionType) {
              mockDbState.sessions.set(val.id, {
                id: val.id,
                project_id: val.projectId,
                node_id: val.nodeId || null,
                title: val.title,
                session_type: val.sessionType,
                active_message_id: val.activeMessageId || null,
                context_summary: val.contextSummary || '',
                created_at: val.createdAt,
                updated_at: val.updatedAt,
              });
            } else if (val && val.sessionId && val.role) {
              mockDbState.messages.set(val.id, {
                id: val.id,
                session_id: val.sessionId,
                parent_id: val.parentId || null,
                role: val.role,
                content: val.content,
                tool_calls: val.toolCalls || null,
                tool_call_id: val.toolCallId || null,
                tokens_count: val.tokensCount,
                is_pruned: val.isPruned || 0,
                metadata: val.metadata,
                created_at: val.createdAt,
              });
            } else if (val && val.name && val.role) {
              mockDbState.characters.set(val.id, {
                ...val,
                project_id: val.projectId,
                workspace_id: val.workspaceId,
                visual_anchor_prompt: val.visualAnchorPrompt,
                created_at: val.createdAt,
                updated_at: val.updatedAt,
              });
            } else if (val && val.targetId) {
              mockDbState.relationships.set(val.id, {
                ...val,
                project_id: val.projectId,
                source_id: val.sourceId,
                target_id: val.targetId,
              });
            } else if (val && val.type === 'character') {
              mockDbState.knowledgeEntities.set(val.id, {
                ...val,
                project_id: val.projectId,
              });
            } else if (val && val.nodeId) {
              mockDbState.rollingSummaries.set(val.nodeId, {
                node_id: val.nodeId,
                project_id: val.projectId,
                node_title: val.nodeTitle,
                level: val.level,
                summary: val.summary,
                key_events: val.keyEvents,
                character_state_changes: val.characterStateChanges,
                relationship_changes: val.relationshipChanges,
                generated_at: val.generatedAt,
              });
            }
            return { changes: 1 };
          }),
        })),
      })),
      update: vi.fn(() => ({
        set: vi.fn((val: any) => ({
          where: vi.fn((cond: any) => ({
            run: vi.fn(() => {
              const params = extractParams(cond);
              for (const p of params) {
                if (mockDbState.sessions.has(p)) {
                  const sess = mockDbState.sessions.get(p)!;
                  if (val.activeMessageId !== undefined) sess.active_message_id = val.activeMessageId;
                  if (val.contextSummary !== undefined) sess.context_summary = val.contextSummary;
                  if (val.updatedAt) sess.updated_at = val.updatedAt;
                }
                if (mockDbState.messages.has(p)) {
                  const msg = mockDbState.messages.get(p)!;
                  if (val.content !== undefined) msg.content = val.content;
                  if (val.tokensCount !== undefined) msg.tokens_count = val.tokensCount;
                  if (val.isPruned !== undefined) msg.is_pruned = val.isPruned;
                  if (val.metadata !== undefined)
                    msg.metadata = typeof val.metadata === 'object' ? JSON.stringify(val.metadata) : val.metadata;
                }
                if (mockDbState.outlineNodes.has(p)) {
                  const node = mockDbState.outlineNodes.get(p)!;
                  if (val.aiSummary !== undefined) node.ai_summary = val.aiSummary;
                  if (val.summaryUpdatedAt) node.summary_updated_at = val.summaryUpdatedAt;
                }
              }
              return { changes: 1 };
            }),
          })),
        })),
      })),
      delete: vi.fn(() => ({
        where: vi.fn((cond: any) => ({
          run: vi.fn(() => {
            const params = extractParams(cond);
            for (const p of params) {
              if (mockDbState.sessions.has(p)) {
                mockDbState.sessions.delete(p);
                for (const [mId, m] of mockDbState.messages.entries()) {
                  if (m.session_id === p) mockDbState.messages.delete(mId);
                }
                return { changes: 1 };
              }
            }
            return { changes: 0 };
          }),
        })),
      })),
    };
  }),
  schema: {
    projects: { id: 'id' },
    characters: { id: 'id', projectId: 'project_id', workspaceId: 'workspace_id', name: 'name' },
    relationships: { id: 'id' },
    knowledgeEntities: { id: 'id' },
    chatSessions: { id: 'id', projectId: 'project_id', nodeId: 'node_id' },
    chatMessages: { id: 'id', sessionId: 'session_id' },
    outlineNodes: { id: 'id' },
    rollingSummaries: { id: 'id', nodeId: 'node_id' },
    foreshadowing: { id: 'id' },
  },
}));

import {
  createChatSession,
  getChatSession,
  listChatSessions,
  deleteChatSession,
  appendChatMessage,
  getChatMessage,
  updateChatMessage,
  getActivePathMessages,
  getAllSessionMessages,
  switchActiveBranch,
  pruneToolResults,
  assembleAttentionSinksContext,
} from '../../src/main/agent/chat-session.js';
import {
  checkEntityDisambiguation,
  acceptCharacterProposal,
} from '../../src/main/agent/tools/proposal-tool.js';
import { metabolizeChatSession } from '../../src/main/agent/memory/metabolism.js';
import type { CharacterProposalPayload } from '@shared/types/index.js';

describe('AI 会话历史治理、DAG分支与实体提议系统 (Chat Governance & Proposal System)', () => {
  const projectId = 'test_proj_gov';
  const nodeId = 'node_chap_1';

  beforeEach(() => {
    // 重置基础数据
    mockDbState.sessions.clear();
    mockDbState.messages.clear();
    mockDbState.projects.set(projectId, { id: projectId, workspace_id: 'default', name: '星渊编年史' });
    mockDbState.outlineNodes.set(nodeId, { id: nodeId, project_id: projectId, title: '第一章：幽暗回声', level: 'chapter' });

    // 植入已有角色作为消歧对照
    mockDbState.characters.set('char_mentor', {
      id: 'char_mentor',
      project_id: projectId,
      workspace_id: 'default',
      name: '苏格拉底',
      aliases: JSON.stringify(['大哲人', '先知老者']),
      role: 'supporting',
      summary: '主角的心灵导师',
      appearance: '白袍老者',
      visual_anchor_prompt: 'old sage with white robe',
      personality: JSON.stringify(['睿智', '沉静']),
      motivation: '探寻世界终极真理',
    });
  });

  // --------------------------------------------------------------------------
  // 1. 会话 CRUD 与生命周期
  // --------------------------------------------------------------------------
  it('支持创建、查询、列表与删除 ChatSession', () => {
    const session = createChatSession({
      projectId,
      nodeId,
      title: '第一章灵感探讨',
      sessionType: 'cowrite',
    });

    expect(session.id).toMatch(/^cs_/);
    expect(session.projectId).toBe(projectId);
    expect(session.nodeId).toBe(nodeId);
    expect(session.title).toBe('第一章灵感探讨');

    const fetched = getChatSession(session.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.title).toBe('第一章灵感探讨');

    const list = listChatSessions(projectId, nodeId);
    expect(list.some((s) => s.id === session.id)).toBe(true);

    const deleted = deleteChatSession(session.id);
    expect(deleted).toBe(true);
    expect(getChatSession(session.id)).toBeNull();
  });

  // --------------------------------------------------------------------------
  // 2. DAG 消息树、活跃路径与分支切换 (Branching & Time-Travel)
  // --------------------------------------------------------------------------
  it('正确支持 DAG 消息树追踪与历史分支切换', () => {
    const session = createChatSession({ projectId, title: '分支时间旅行测试' });

    // 1. 用户提问 (M1 根节点)
    const m1 = appendChatMessage({
      sessionId: session.id,
      role: 'user',
      content: '请帮我构思第一章开头的冲突',
    });
    expect(m1.parentId).toBeNull();

    // 2. 分支 A: 助手输出侦探视角 (M2_A)
    const m2_A = appendChatMessage({
      sessionId: session.id,
      parentId: m1.id,
      role: 'assistant',
      content: '方案 A：以警探视角开篇，凶案现场雨夜。',
    });

    // 3. 沿分支 A 继续深入 (M3_A)
    const m3_A = appendChatMessage({
      sessionId: session.id,
      parentId: m2_A.id,
      role: 'user',
      content: '沿着警探视角写一段环境细节',
    });

    // 验证此时的活跃路径是 M1 -> M2_A -> M3_A
    let activePath = getActivePathMessages(session.id);
    expect(activePath.map((m) => m.id)).toEqual([m1.id, m2_A.id, m3_A.id]);

    // 4. 用户对方案 A 不满意，决定回退到 M1 分叉出方案 B (M2_B)
    const m2_B = appendChatMessage({
      sessionId: session.id,
      parentId: m1.id, // 分叉挂在 M1 之后
      role: 'assistant',
      content: '方案 B：以逃犯视角开篇，喘息声与警笛逼近。',
    });

    // 验证当前活跃分支已自动切换到方案 B: M1 -> M2_B
    activePath = getActivePathMessages(session.id);
    expect(activePath.map((m) => m.id)).toEqual([m1.id, m2_B.id]);

    // 5. 用户想重新切回方案 A (时间旅行切分支)
    const switched = switchActiveBranch(session.id, m3_A.id);
    expect(switched).toBe(true);

    activePath = getActivePathMessages(session.id);
    expect(activePath.map((m) => m.id)).toEqual([m1.id, m2_A.id, m3_A.id]);

    // 获取会话全部消息验证包含分支 A 和分支 B
    const allMsgs = getAllSessionMessages(session.id);
    expect(allMsgs.length).toBe(4);
  });

  // --------------------------------------------------------------------------
  // 3. Tool Result 动态剪枝 (Tool Result Pruning)
  // --------------------------------------------------------------------------
  it('正确将过期的冗长工具返回 JSON 剪枝为精炼摘要并统计节约 Token', () => {
    const session = createChatSession({ projectId, title: '工具剪枝测试' });

    const m1 = appendChatMessage({
      sessionId: session.id,
      role: 'user',
      content: '检查一下这段话的公理设定',
    });

    // 工具调用返回庞大 JSON
    const bulkyAuditJson = JSON.stringify({
      passed: true,
      violations: [],
      raw_ast: new Array(50).fill({ ast_node: 'test', depth: 4 }),
      details: '极为冗长的底层中间检查日志...',
    });

    const mTool = appendChatMessage({
      sessionId: session.id,
      parentId: m1.id,
      role: 'tool',
      content: bulkyAuditJson,
    });

    const m2 = appendChatMessage({
      sessionId: session.id,
      parentId: mTool.id,
      role: 'assistant',
      content: '已完成设定审查，正文完全合规。',
    });

    const m3 = appendChatMessage({
      sessionId: session.id,
      parentId: m2.id,
      role: 'user',
      content: '很好，请接着写下一段',
    });

    const m4 = appendChatMessage({
      sessionId: session.id,
      parentId: m3.id,
      role: 'assistant',
      content: '主角迈步走入了深渊大门...',
    });

    // 执行剪枝：保留最近 0 轮工具，把 mTool 剪枝
    const pruneResult = pruneToolResults(session.id, 0);
    expect(pruneResult.prunedCount).toBe(1);
    expect(pruneResult.tokensSaved).toBeGreaterThan(50);

    // 验证数据库中该消息已被压缩并标记
    const activePath = getActivePathMessages(session.id);
    const prunedMsg = activePath.find((m) => m.id === mTool.id);
    expect(prunedMsg?.isPruned).toBe(1);
    expect(prunedMsg?.content).toContain('设定审计结论: 合规通过');
    expect(prunedMsg?.content).not.toContain('raw_ast');
  });

  // --------------------------------------------------------------------------
  // 4. Attention Sinks 锚定上下文窗口组装
  // --------------------------------------------------------------------------
  it('依照 Attention Sinks 原则保留首端目标与尾端窗口，折叠中间协商历史', () => {
    const session = createChatSession({ projectId, title: 'Attention Sinks 测试' });
    let lastId: string | null = null;

    // 构造 8 轮交互
    for (let i = 1; i <= 8; i++) {
      const msg = appendChatMessage({
        sessionId: session.id,
        parentId: lastId,
        role: i % 2 === 1 ? 'user' : 'assistant',
        content: `第 ${i} 轮交互内容：${i === 1 ? '核心任务：探寻失落神庙' : `推进细节 ${i}`}`,
      });
      lastId = msg.id;
    }

    const path = getActivePathMessages(session.id);
    expect(path.length).toBe(8);

    // 组装 Attention Sinks 上下文 (保留首端 + 最近 3 条)
    const assembled = assembleAttentionSinksContext(path, 4000, 3);
    expect(assembled.hasFoldedHistory).toBe(true);

    // 应该包含：1条首端锚点 + 1条折叠中间简报 + 3条尾端窗口 = 共 5 条消息
    expect(assembled.messages.length).toBe(5);

    // 首端第一条必须保持原样
    const firstMsgText = (assembled.messages[0].content[0] as any).text;
    expect(firstMsgText).toContain('核心任务：探寻失落神庙');

    // 中间必须出现折叠提示标记
    const foldedMsgText = (assembled.messages[1].content[0] as any).text;
    expect(foldedMsgText).toContain('上下文折叠：以下为会话中间协商过程摘要');

    // 尾端最后一条必须是第 8 轮
    const lastMsgText = (assembled.messages[4].content[0] as any).text;
    expect(lastMsgText).toContain('第 8 轮交互内容');
  });

  // --------------------------------------------------------------------------
  // 5. 角色实体消歧与提议卡落盘 (Entity Disambiguation & Proposal Tool)
  // --------------------------------------------------------------------------
  it('角色消歧检测：同名或命中别名时能准确识别去重', () => {
    // 1. 测试同名撞车
    const exactCheck = checkEntityDisambiguation(projectId, '苏格拉底');
    expect(exactCheck.isDuplicate).toBe(true);
    expect(exactCheck.match?.matchType).toBe('exact_name');

    // 2. 测试别名撞车 ("先知老者" 是苏格拉底的别名)
    const aliasCheck = checkEntityDisambiguation(projectId, '先知老者');
    expect(aliasCheck.isDuplicate).toBe(true);
    expect(aliasCheck.match?.matchType).toBe('alias');

    // 3. 测试全新独立角色
    const newCheck = checkEntityDisambiguation(projectId, '西弗勒斯', ['盲眼占星师']);
    expect(newCheck.isDuplicate).toBe(false);
  });

  it('创作者一键采纳角色提议卡：原子化写入 characters、L1 图谱与关系网', () => {
    const proposal: CharacterProposalPayload = {
      name: '西弗勒斯',
      aliases: ['盲眼占星师', '面具魔导师'],
      role: 'antagonist',
      summary: '观测深渊群星的狂热占星家',
      appearance: '身披群星刺绣斗篷，覆黄铜面具',
      visualAnchorPrompt: 'blind astrologer, brass mask, starry mantle, silver astrolabe',
      personality: ['冷酷', '偏执', '宿命论'],
      backstory: '曾经是观星议会最年轻的贤者',
      motivation: '唤醒沉睡在星核深处的古代意志',
      weaknesses: ['面具脱落时魔力失控'],
      abilities: [{ name: '星轨逆转', description: '扭曲三秒内的局部因果' }],
      constraints: ['每次施法将灼伤双瞳'],
      relationToActiveCharacters: [
        {
          targetCharacterName: '苏格拉底',
          relationType: '宿敌',
          description: '理念截然对立的学术死敌',
        },
      ],
    };

    const createdChar = acceptCharacterProposal(projectId, proposal);
    expect(createdChar.id).toMatch(/^char_/);
    expect(createdChar.name).toBe('西弗勒斯');
    expect(createdChar.visualAnchorPrompt).toContain('blind astrologer');

    // 验证 characters 表
    const charRow = mockDbState.characters.get(createdChar.id);
    expect(charRow).not.toBeNull();
    expect(charRow.role).toBe('antagonist');

    // 验证 L1 知识图谱实体表 (knowledge_entities)
    let foundKe = false;
    for (const ke of mockDbState.knowledgeEntities.values()) {
      if (ke.name === '西弗勒斯') foundKe = true;
    }
    expect(foundKe).toBe(true);

    // 验证 relationships 表
    let foundRel = false;
    for (const rel of mockDbState.relationships.values()) {
      if (rel.source_id === createdChar.id && rel.type === '宿敌') foundRel = true;
    }
    expect(foundRel).toBe(true);
  });

  // --------------------------------------------------------------------------
  // 6. 会话向长期记忆代谢 (Memory Metabolism)
  // --------------------------------------------------------------------------
  it('会话记忆代谢：将推演对话消化沉淀为 L2 滚动摘要与节点大纲总结', async () => {
    const session = createChatSession({
      projectId,
      nodeId,
      title: '第一章高潮情节研讨',
    });

    appendChatMessage({
      sessionId: session.id,
      role: 'user',
      content: '西弗勒斯在祭坛上撕开了星辰封印，苏格拉底赶来阻止。',
    });

    appendChatMessage({
      sessionId: session.id,
      role: 'assistant',
      content: '双方爆发激烈交锋，西弗勒斯释放星轨逆转，苏格拉底身负重伤但成功护住核心罗盘。',
    });

    // 触发代谢
    const metabolism = await metabolizeChatSession(session.id);
    expect(metabolism.sessionId).toBe(session.id);
    expect(metabolism.summary.length).toBeGreaterThan(10);

    // 验证 chat_sessions 的 context_summary 已被更新
    const sess = mockDbState.sessions.get(session.id);
    expect(sess?.context_summary).toBe(metabolism.summary);

    // 验证 outline_nodes 的 ai_summary 已被写回
    const node = mockDbState.outlineNodes.get(nodeId);
    expect(node?.ai_summary).toBe(metabolism.summary);

    // 验证 rolling_summaries 表记录
    const summary = mockDbState.rollingSummaries.get(nodeId);
    expect(summary?.summary).toBe(metabolism.summary);
  });

  it('原位断点消息更新：支持查询单条消息并原位更新其内容与暂停状态元数据', () => {
    const session = createChatSession({ projectId, nodeId, title: '断点恢复测试' });
    const msg = appendChatMessage({
      sessionId: session.id,
      role: 'assistant',
      content: '林澈拔出光刃，正要冲上前去……（创作者已暂停推演）',
      metadata: { isPaused: true },
    });

    const retrieved = getChatMessage(msg.id);
    expect(retrieved).not.toBeNull();
    expect(retrieved?.content).toContain('创作者已暂停推演');

    // 原位断点恢复更新
    const updated = updateChatMessage(msg.id, {
      content: '林澈拔出光刃，正要冲上前去，却见黑雾中浮现出一双猩红的眼眸。',
      metadata: { isPaused: false },
    });
    expect(updated).toBe(true);

    const recheck = getChatMessage(msg.id);
    expect(recheck?.content).toBe('林澈拔出光刃，正要冲上前去，却见黑雾中浮现出一双猩红的眼眸。');
    expect(JSON.parse(recheck?.metadata || '{}').isPaused).toBe(false);
  });
});


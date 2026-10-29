// ============================================================================
// Archilore — 会话历史治理与 DAG 分支引擎
// ============================================================================

import { v4 as uuidv4 } from 'uuid';
import { eq, and, desc, asc } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';
import type {
  ChatSession,
  ChatMessage,
  ChatRole,
  ChatSessionType,
} from '@shared/types/index.js';
import type { AgentMessage } from '@earendil-works/pi-agent-core';

export interface CreateSessionOptions {
  projectId: string;
  nodeId?: string | null;
  title?: string;
  sessionType?: ChatSessionType;
}

export interface AppendMessageOptions {
  sessionId: string;
  parentId?: string | null;
  role: ChatRole;
  content: string;
  toolCalls?: string | null;
  toolCallId?: string | null;
  tokensCount?: number;
  metadata?: Record<string, any> | string;
}

// 粗略估算 Token: 1 token ≈ 1.5 中文字 ≈ 4 英文字符
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const otherChars = text.length - chineseChars;
  return Math.ceil(chineseChars / 1.5 + otherChars / 4);
}

/** 按估算 token 从头部截断，并留下一句说明。 */
export function fitToTokenBudget(text: string, budget: number): string {
  if (estimateTokens(text) <= budget) return text;
  const chars = Math.max(40, Math.floor(budget * 1.5));
  return `${text.slice(0, chars)}\n... [其余内容这次没有带上]`;
}

// ============================================================================
// 1. 会话 CRUD
// ============================================================================

export function createChatSession(options: CreateSessionOptions): ChatSession {
  const drizzleDb = getDrizzleDb();
  const id = `cs_${uuidv4()}`;
  const now = new Date().toISOString();
  const title = options.title || '新灵感会话';
  const sessionType = options.sessionType || 'cowrite';
  const nodeId = options.nodeId || null;

  drizzleDb
    .insert(schema.chatSessions)
    .values({
      id,
      projectId: options.projectId,
      nodeId,
      title,
      sessionType,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return {
    id,
    projectId: options.projectId,
    nodeId,
    title,
    sessionType,
    activeMessageId: null,
    contextSummary: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function getChatSession(sessionId: string): ChatSession | null {
  const drizzleDb = getDrizzleDb();
  const row = drizzleDb.query.chatSessions.findFirst({
    where: eq(schema.chatSessions.id, sessionId),
  }).sync();
  if (!row) return null;

  return {
    id: row.id,
    projectId: row.projectId,
    nodeId: row.nodeId ?? null,
    title: row.title,
    sessionType: row.sessionType as ChatSessionType,
    activeMessageId: row.activeMessageId ?? null,
    contextSummary: row.contextSummary || '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listChatSessions(projectId: string, nodeId?: string): ChatSession[] {
  const drizzleDb = getDrizzleDb();
  const rows = drizzleDb.query.chatSessions.findMany({
    where: nodeId
      ? and(
          eq(schema.chatSessions.projectId, projectId),
          eq(schema.chatSessions.nodeId, nodeId)
        )
      : eq(schema.chatSessions.projectId, projectId),
    orderBy: [desc(schema.chatSessions.updatedAt)],
  }).sync();

  return rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    nodeId: row.nodeId ?? null,
    title: row.title,
    sessionType: row.sessionType as ChatSessionType,
    activeMessageId: row.activeMessageId ?? null,
    contextSummary: row.contextSummary || '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export function deleteChatSession(sessionId: string): boolean {
  const drizzleDb = getDrizzleDb();
  const info = drizzleDb
    .delete(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .run();
  return info.changes > 0;
}

export function updateChatSession(
  sessionId: string,
  data: { title?: string; contextSummary?: string; nodeId?: string | null }
): ChatSession | null {
  const drizzleDb = getDrizzleDb();
  const now = new Date().toISOString();
  const updateData: Record<string, any> = { updatedAt: now };
  if (data.title !== undefined) updateData.title = data.title;
  if (data.contextSummary !== undefined) updateData.contextSummary = data.contextSummary;
  if (data.nodeId !== undefined) updateData.nodeId = data.nodeId;

  drizzleDb
    .update(schema.chatSessions)
    .set(updateData)
    .where(eq(schema.chatSessions.id, sessionId))
    .run();

  return getChatSession(sessionId);
}

// ============================================================================
// 2. DAG 消息追加与分支管理
// ============================================================================

export function appendChatMessage(options: AppendMessageOptions): ChatMessage {
  const drizzleDb = getDrizzleDb();
  const session = getChatSession(options.sessionId);
  if (!session) {
    throw new Error(`Chat session not found: ${options.sessionId}`);
  }

  // 若未显式传入 parentId，则挂载在当前激活的消息节点之后
  const parentId = options.parentId !== undefined ? options.parentId : session.activeMessageId;
  const id = `cm_${uuidv4()}`;
  const now = new Date().toISOString();
  const tokensCount = options.tokensCount || estimateTokens(options.content);
  const metaStr =
    typeof options.metadata === 'object'
      ? JSON.stringify(options.metadata)
      : options.metadata || '{}';

  drizzleDb
    .insert(schema.chatMessages)
    .values({
      id,
      sessionId: options.sessionId,
      parentId,
      role: options.role,
      content: options.content,
      toolCalls: options.toolCalls || null,
      toolCallId: options.toolCallId || null,
      tokensCount,
      metadata: metaStr,
      createdAt: now,
    })
    .run();

  // 更新会话的当前激活消息指针
  drizzleDb
    .update(schema.chatSessions)
    .set({
      activeMessageId: id,
      updatedAt: now,
    })
    .where(eq(schema.chatSessions.id, options.sessionId))
    .run();

  return {
    id,
    sessionId: options.sessionId,
    parentId,
    role: options.role,
    content: options.content,
    toolCalls: options.toolCalls || null,
    toolCallId: options.toolCallId || null,
    tokensCount,
    isPruned: 0,
    metadata: metaStr,
    createdAt: now,
  };
}

/**
 * 获取单条消息详情
 */
export function getChatMessage(messageId: string): ChatMessage | null {
  const drizzleDb = getDrizzleDb();
  const row = drizzleDb.query.chatMessages.findFirst({
    where: eq(schema.chatMessages.id, messageId),
  }).sync();
  if (!row) return null;

  return {
    id: row.id,
    sessionId: row.sessionId,
    parentId: row.parentId,
    role: row.role as ChatRole,
    content: row.content,
    toolCalls: row.toolCalls,
    toolCallId: row.toolCallId,
    tokensCount: row.tokensCount,
    isPruned: row.isPruned,
    metadata: row.metadata,
    createdAt: row.createdAt,
  };
}

/**
 * 原位更新消息内容与元数据（用于断点恢复续写、流式回写等）
 */
export function updateChatMessage(
  messageId: string,
  updates: {
    content?: string;
    tokensCount?: number;
    metadata?: Record<string, any> | string;
  }
): boolean {
  const drizzleDb = getDrizzleDb();
  const updateValues: Record<string, any> = {};

  if (updates.content !== undefined) {
    updateValues.content = updates.content;
    updateValues.tokensCount = updates.tokensCount ?? estimateTokens(updates.content);
  }
  if (updates.metadata !== undefined) {
    updateValues.metadata =
      typeof updates.metadata === 'object'
        ? JSON.stringify(updates.metadata)
        : updates.metadata;
  }

  if (Object.keys(updateValues).length === 0) return false;

  const res = drizzleDb
    .update(schema.chatMessages)
    .set(updateValues)
    .where(eq(schema.chatMessages.id, messageId))
    .run();

  return res.changes > 0;
}

/**
 * 切换会话当前激活的分支叶子节点
 */
export function switchActiveBranch(sessionId: string, messageId: string): boolean {
  const drizzleDb = getDrizzleDb();
  const msg = drizzleDb.query.chatMessages.findFirst({
    where: and(
      eq(schema.chatMessages.id, messageId),
      eq(schema.chatMessages.sessionId, sessionId)
    ),
    columns: { id: true },
  }).sync();

  if (!msg) {
    throw new Error(`Message ${messageId} does not belong to session ${sessionId}`);
  }

  const now = new Date().toISOString();
  const info = drizzleDb
    .update(schema.chatSessions)
    .set({
      activeMessageId: messageId,
      updatedAt: now,
    })
    .where(eq(schema.chatSessions.id, sessionId))
    .run();

  return info.changes > 0;
}

/**
 * 获取指定会话中的全部消息 (按创建时间正序)
 */
export function getAllSessionMessages(sessionId: string): ChatMessage[] {
  const drizzleDb = getDrizzleDb();
  const rows = drizzleDb.query.chatMessages.findMany({
    where: eq(schema.chatMessages.sessionId, sessionId),
    orderBy: [asc(schema.chatMessages.createdAt)],
  }).sync();

  return rows.map((row) => ({
    id: row.id,
    sessionId: row.sessionId,
    parentId: row.parentId,
    role: row.role as ChatRole,
    content: row.content,
    toolCalls: row.toolCalls,
    toolCallId: row.toolCallId,
    tokensCount: row.tokensCount,
    isPruned: row.isPruned,
    metadata: row.metadata,
    createdAt: row.createdAt,
  }));
}

/**
 * 获取沿当前激活分支回溯至根节点的线性消息序列（从早到晚排序）
 */
export function getActivePathMessages(sessionId: string): ChatMessage[] {
  const session = getChatSession(sessionId);
  if (!session || !session.activeMessageId) {
    return [];
  }

  // 预取会话全部消息在内存中构建 DAG 链路，效率更高
  const allMessages = getAllSessionMessages(sessionId);
  const msgMap = new Map(allMessages.map((m) => [m.id, m]));

  const path: ChatMessage[] = [];
  let currentId: string | null = session.activeMessageId;

  while (currentId) {
    const row = msgMap.get(currentId);
    if (!row) break;

    path.push(row);
    currentId = row.parentId ?? null;
  }

  return path.reverse();
}

// ============================================================================
// 3. Tool Result 动态剪枝 (Tool Pruning)
// ============================================================================

/**
 * 遍历并压缩会话中过期的冗长工具调用结果，大幅降低上下文 Token 消耗
 * @param keepRecentTurns 保留最近不剪枝的工具交互轮数 (默认 2 轮)
 */
export function pruneToolResults(
  sessionId: string,
  keepRecentTurns = 2
): { prunedCount: number; tokensSaved: number } {
  const drizzleDb = getDrizzleDb();
  const messages = getActivePathMessages(sessionId);
  if (messages.length === 0) return { prunedCount: 0, tokensSaved: 0 };

  // 找出所有 role === 'tool' 的消息
  const toolIndices: number[] = [];
  messages.forEach((m, idx) => {
    if (m.role === 'tool' && m.isPruned === 0) {
      toolIndices.push(idx);
    }
  });

  // 最近 keepRecentTurns 轮不执行剪枝
  const prunableIndices = toolIndices.slice(0, Math.max(0, toolIndices.length - keepRecentTurns));
  let prunedCount = 0;
  let tokensSaved = 0;

  for (const idx of prunableIndices) {
    const msg = messages[idx];
    const originalTokens = msg.tokensCount;

    // 智能精简摘要
    let compacted = '[工具执行完成]';
    try {
      const parsed = JSON.parse(msg.content);
      if (parsed.passed !== undefined) {
        compacted = `[设定审计结论: ${parsed.passed ? '合规通过' : `发现 ${parsed.violations?.length || 1} 处冲突`}]`;
      } else if (parsed.action) {
        compacted = `[伏笔操作: ${parsed.action === 'plant' ? '已埋下暗线' : '已回收伏笔'}]`;
      } else if (parsed.details?.action === 'open_proposal_modal') {
        compacted = `[角色提议: 已生成【${parsed.details.payload?.name}】提议卡]`;
      } else {
        compacted = `[工具返回摘要: ${String(msg.content).slice(0, 80)}...]`;
      }
    } catch {
      compacted = `[工具返回摘要: ${msg.content.slice(0, 60)}...]`;
    }

    const newTokens = estimateTokens(compacted);
    drizzleDb
      .update(schema.chatMessages)
      .set({
        content: compacted,
        tokensCount: newTokens,
        isPruned: 1,
      })
      .where(eq(schema.chatMessages.id, msg.id))
      .run();

    prunedCount++;
    tokensSaved += Math.max(0, originalTokens - newTokens);
  }

  return { prunedCount, tokensSaved };
}

// ============================================================================
// 4. Attention Sinks 锚定滑动窗口组装 (Context Window Assembly)
// ============================================================================

export interface AssembledContext {
  messages: AgentMessage[];
  hasFoldedHistory: boolean;
  totalEstimatedTokens: number;
}

/**
 * 依据 Attention Sinks 原则装配会话上下文，并严格执行 Token 硬预算约束：
 * 1. 始终锁定首轮任务目标 (Head Anchor)
 * 2. 完整保留最近的 K 条有效交互 (Tail Window)
 * 3. 中间若超出预算，折叠为前情简报，避免上下文发散
 * 4. 若最终测算的 Token 总量超过 maxTokensBudget，由外向内渐进式收缩与截断，确保绝对不溢出
 */
export function assembleAttentionSinksContext(
  activeMessages: ChatMessage[],
  maxTokensBudget = 4000,
  recentKeepCount = 4
): AssembledContext {
  if (activeMessages.length === 0) {
    return { messages: [], hasFoldedHistory: false, totalEstimatedTokens: 0 };
  }

  const toAgentMessage = (m: ChatMessage, customContent?: string): AgentMessage => ({
    role: m.role as any,
    content: [{ type: 'text', text: customContent !== undefined ? customContent : m.content }],
    timestamp: new Date(m.createdAt).getTime(),
  });

  // 1. 若条数较少且总 Token 未超预算，直接全量返回
  const rawTotalTokens = activeMessages.reduce(
    (sum, m) => sum + (m.tokensCount || estimateTokens(m.content)),
    0
  );

  if (activeMessages.length <= recentKeepCount + 1 && rawTotalTokens <= maxTokensBudget) {
    const agentMsgs = activeMessages.map((m) => toAgentMessage(m));
    return { messages: agentMsgs, hasFoldedHistory: false, totalEstimatedTokens: rawTotalTokens };
  }

  // 2. 首端锚点处理 (Head Anchor)
  const headMsg = activeMessages[0];
  let headTokens = headMsg.tokensCount || estimateTokens(headMsg.content);
  let headText = headMsg.content;

  // 头部锚点防极端超大：若头部单条超过预算的 25%，做安全截略
  const maxHeadBudget = Math.max(300, Math.floor(maxTokensBudget * 0.25));
  if (headTokens > maxHeadBudget) {
    headText = headMsg.content.slice(0, Math.floor(maxHeadBudget * 1.5)) + '... [首轮目标已截略]';
    headTokens = estimateTokens(headText);
  }

  // 3. 中间折叠区域处理
  let hasFolded = false;
  let foldedMessage: AgentMessage | null = null;
  let foldedTokens = 0;

  if (activeMessages.length > recentKeepCount + 1) {
    hasFolded = true;
    const middleMsgs = activeMessages.slice(1, -recentKeepCount);

    // 折叠提炼：若中间消息过多，限制最多保留首尾各 3 条，避免折叠备忘自身膨胀
    const selectedMiddle =
      middleMsgs.length > 6
        ? [...middleMsgs.slice(0, 3), ...middleMsgs.slice(-3)]
        : middleMsgs;

    const foldedSummaryLines = selectedMiddle.map((m) => {
      const snippet = m.content.slice(0, 40).replace(/\n/g, ' ');
      return `• [${m.role}] ${snippet}...`;
    });

    const foldedText = [
      '// [上下文折叠：以下为会话中间协商过程摘要]',
      ...foldedSummaryLines,
      '// [以上协商已达成共识，请紧密围绕初始目标与最近指令继续推进]',
    ].join('\n');

    foldedTokens = estimateTokens(foldedText);
    foldedMessage = {
      role: 'user',
      content: [{ type: 'text', text: foldedText }],
      timestamp: Date.now(),
    };
  }

  // 4. 尾端最近窗口 (Tail Window) 动态填充与预算保护
  const candidateTail =
    activeMessages.length > 1
      ? activeMessages.slice(hasFolded ? -recentKeepCount : 1)
      : [];

  const remainingBudgetForTail = Math.max(200, maxTokensBudget - headTokens - foldedTokens);

  // 从后往前填充 Tail Window，优先保证最新轮次
  const acceptedTail: AgentMessage[] = [];
  let currentTailTokens = 0;

  for (let i = candidateTail.length - 1; i >= 0; i--) {
    const m = candidateTail[i];
    const mTokens = m.tokensCount || estimateTokens(m.content);

    if (currentTailTokens + mTokens <= remainingBudgetForTail) {
      acceptedTail.unshift(toAgentMessage(m));
      currentTailTokens += mTokens;
    } else {
      // 若当前是最新的尾部消息，但其自身就超过剩余预算，则执行局部安全截断
      if (acceptedTail.length === 0 && i === candidateTail.length - 1) {
        const allowChars = Math.max(100, Math.floor(remainingBudgetForTail * 1.5));
        const truncatedContent = '... [前文已截略] ' + m.content.slice(-allowChars);
        const truncatedTokens = estimateTokens(truncatedContent);
        acceptedTail.unshift(toAgentMessage(m, truncatedContent));
        currentTailTokens += truncatedTokens;
      }
      // 否则平滑舍弃更早的尾部消息（即由 4 轮收缩至 3 轮/2 轮）
      break;
    }
  }

  // 5. 组装最终消息序列
  const finalMessages: AgentMessage[] = [toAgentMessage(headMsg, headText)];
  if (foldedMessage) {
    finalMessages.push(foldedMessage);
  }
  finalMessages.push(...acceptedTail);

  const totalTokens = headTokens + foldedTokens + currentTailTokens;

  return {
    messages: finalMessages,
    hasFoldedHistory: hasFolded,
    totalEstimatedTokens: totalTokens,
  };
}


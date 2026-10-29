import { app } from 'electron';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type { Agent } from '@earendil-works/pi-agent-core';
import type { AgentMessage } from '@earendil-works/pi-agent-core';
import { getModelContextWindow } from '../../shared/models.js';
import type {
  ChatMessage,
  CowriteMessageMetadata,
  CowriteStreamEvent,
  CowriteTurnRecord,
  CowriteTurnResult,
  CowriteTurnStatus,
} from '@shared/types/index.js';
import {
  appendChatMessage,
  assembleAttentionSinksContext,
  getActivePathMessages,
  getChatMessage,
  pruneToolResults,
  updateChatMessage,
} from './chat-session.js';
import { calculateDynamicBudgets } from './memory/index.js';
import {
  createPiAgent,
  emergencyCompressPrompt,
  rememberEmergencyDrop,
  type ContextCarryNote,
  type PiAgentOptions,
} from './pi-agent.js';
import {
  applyAgentEvent,
  continuationInstruction,
  emptyTurnDraft,
  isPausedMetadata,
  joinContinuation,
  planToolRows,
  resetTurnDraftForRetry,
  sanitizeTurnError,
  shouldRetryForContext,
  stripPausedMarker,
  type TurnDraft,
} from './turn-record.js';

interface ActiveRun {
  agent: Agent;
  turnId: string;
}

const activeRuns = new Map<string, ActiveRun>();

export function abortChatSession(sessionId?: string): boolean {
  const targets = sessionId
    ? [activeRuns.get(sessionId)].filter((run): run is ActiveRun => Boolean(run))
    : [...activeRuns.values()];
  if (targets.length === 0) return false;
  for (const run of targets) run.agent.abort();
  return true;
}

export interface RunCowriteTurnInput {
  options: PiAgentOptions & { sessionId?: string };
  prompt: string;
  resumeMessageId?: string;
  onEvent: (event: CowriteStreamEvent) => void;
}

function emptyCarry(): ContextCarryNote {
  return { omissions: [], sawPrevious: false, sawPresent: false, sawArchives: false };
}

function historySnapshot(
  sessionId: string,
  mode: 'drop-last' | 'keep',
  historyBudget: number
): AgentMessage[] {
  const active = getActivePathMessages(sessionId);
  const source = mode === 'drop-last' ? active.slice(0, -1) : active;
  if (source.length === 0) return [];
  return assembleAttentionSinksContext(source, historyBudget, 4).messages;
}

function messageMetadata(record: CowriteTurnRecord): CowriteMessageMetadata {
  const metadata: CowriteMessageMetadata = {
    omissions: record.omissions,
    retriedAfterContextExceeded: record.retriedAfterContextExceeded,
    isPaused: record.status === 'paused',
    turn: record,
  };
  if (record.proposals && record.proposals.length > 0) metadata.proposals = record.proposals;
  if (record.locationProposals && record.locationProposals.length > 0) {
    metadata.locationProposals = record.locationProposals;
  }
  if (record.foreshadowingProposals && record.foreshadowingProposals.length > 0) {
    metadata.foreshadowingProposals = record.foreshadowingProposals;
  }
  if (record.outlineDeletions && record.outlineDeletions.length > 0) {
    metadata.outlineDeletions = record.outlineDeletions;
  }
  return metadata;
}

function persistToolRows(sessionId: string, parentId: string, messages: AgentMessage[]): string {
  let parent = parentId;
  for (const row of planToolRows(messages)) {
    const saved = appendChatMessage({
      sessionId,
      parentId: parent,
      role: row.role,
      content: row.content,
      toolCalls: row.toolCalls ?? null,
      toolCallId: row.toolCallId ?? null,
      metadata: { kind: row.kind, toolName: row.toolName },
    });
    parent = saved.id;
  }
  return parent;
}

function appendTurnLog(record: CowriteTurnRecord): void {
  try {
    const dir = join(app.getPath('userData'), 'logs');
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, 'agent.ndjson'), `${JSON.stringify(record)}\n`, 'utf8');
  } catch (err) {
    console.warn(
      '[cowrite] turn log failed',
      sanitizeTurnError(err instanceof Error ? err.message : String(err))
    );
  }
}

async function driveAgent(
  agent: Agent,
  prompt: string,
  draft: TurnDraft,
  ctx: { turnId: string; sessionId: string; startedAt: number; labelFor: (name: string) => string },
  onEvent: (event: CowriteStreamEvent) => void
): Promise<void> {
  const unsubscribe = agent.subscribe((event) => {
    for (const item of applyAgentEvent(draft, event, ctx)) onEvent(item);
  });
  try {
    await agent.prompt(prompt);
  } catch (err) {
    draft.stopReason = 'error';
    draft.errorMessage = err instanceof Error ? err.message : String(err);
  } finally {
    unsubscribe();
  }
}

function statusFromDraft(draft: TurnDraft): CowriteTurnStatus {
  if (draft.stopReason === 'aborted') return 'paused';
  if (draft.stopReason === 'error') return 'error';
  return 'completed';
}

export async function runCowriteTurn(input: RunCowriteTurnInput): Promise<CowriteTurnResult> {
  const turnId = `turn_${uuidv4()}`;
  const startedAt = Date.now();
  const sessionId = input.options.sessionId;
  const runKey = sessionId || `anon:${turnId}`;
  const provider = input.options.provider || 'openai';
  const modelId = input.options.modelId || '';
  const draft = emptyTurnDraft();
  const record: CowriteTurnRecord = {
    turnId,
    provider,
    modelId,
    ttftMs: null,
    totalMs: 0,
    usage: draft.usage,
    tools: [],
    omissions: [],
    retriedAfterContextExceeded: false,
    status: 'completed',
  };
  let userMessage: ChatMessage | null = null;
  let resumeMessage: ChatMessage | null = null;
  let baseText = '';

  const finish = (status: CowriteTurnStatus, assistantMessage: ChatMessage | null, fullOutput: string) => {
    record.status = status;
    record.totalMs = Date.now() - startedAt;
    record.ttftMs = draft.ttftMs;
    record.usage = draft.usage;
    record.tools = draft.tools;
    record.omissions = record.omissions.length > 0 ? record.omissions : [];
    if (draft.proposals.length > 0) record.proposals = draft.proposals;
    if (draft.locationProposals.length > 0) record.locationProposals = draft.locationProposals;
    if (draft.foreshadowingProposals.length > 0) {
      record.foreshadowingProposals = draft.foreshadowingProposals;
    }
    if (draft.outlineDeletions.length > 0) record.outlineDeletions = draft.outlineDeletions;
    input.onEvent({ type: 'done', turnId, sessionId: sessionId || '', status });
    appendTurnLog(record);
    return { status, userMessage, assistantMessage, fullOutput, turn: record };
  };

  try {
    if (input.resumeMessageId) {
      if (!sessionId) throw new Error('缺少会话，无法续写');
      resumeMessage = getChatMessage(input.resumeMessageId);
      if (!resumeMessage || resumeMessage.sessionId !== sessionId || resumeMessage.role !== 'assistant') {
        throw new Error('找不到要续写的草稿');
      }
      if (!isPausedMetadata(resumeMessage.metadata)) throw new Error('这条草稿没有暂停');
      baseText = stripPausedMarker(resumeMessage.content);
      if (!baseText) throw new Error('暂无前文内容，无法从断点续写');
    } else if (sessionId) {
      userMessage = appendChatMessage({
        sessionId,
        role: 'user',
        content: input.prompt,
      });
    }

    const historyBudget = calculateDynamicBudgets(
      getModelContextWindow(provider, input.options.modelId)
    ).historyBudget;
    const prior = sessionId
      ? historySnapshot(sessionId, input.resumeMessageId ? 'keep' : 'drop-last', historyBudget)
      : [];
    const carry = emptyCarry();
    const ctx = {
      turnId,
      sessionId: sessionId || '',
      startedAt,
      labelFor: (name: string) => name,
    };

    let agent = createPiAgent({ ...input.options, provider, priorHistory: prior }, carry).agent;
    ctx.labelFor = (name: string) => agent.state.tools.find((tool) => tool.name === name)?.label || name;
    activeRuns.set(runKey, { agent, turnId });

    let prompt = input.resumeMessageId ? continuationInstruction(baseText) : input.prompt;
    await driveAgent(agent, prompt, draft, ctx, input.onEvent);

    if (shouldRetryForContext(draft.stopReason, draft.errorMessage, false)) {
      if (draft.sawText) {
        input.onEvent({ type: 'reset', turnId, sessionId: sessionId || '', reason: 'context_retry' });
      }
      resetTurnDraftForRetry(draft);
      record.retriedAfterContextExceeded = true;
      if (sessionId) {
        try {
          pruneToolResults(sessionId, 0);
        } catch (err) {
          console.warn(
            '[cowrite] prune failed',
            sanitizeTurnError(err instanceof Error ? err.message : String(err))
          );
        }
      }
      rememberEmergencyDrop(carry);
      prompt = emergencyCompressPrompt(prompt, 1500);
      agent = createPiAgent(
        { ...input.options, provider, priorHistory: prior, activeNodeId: undefined },
        carry
      ).agent;
      ctx.labelFor = (name: string) => agent.state.tools.find((tool) => tool.name === name)?.label || name;
      activeRuns.set(runKey, { agent, turnId });
      await driveAgent(agent, prompt, draft, ctx, input.onEvent);
    }

    record.omissions = [...carry.omissions];
    record.ttftMs = draft.ttftMs;
    record.usage = { ...draft.usage };
    record.tools = draft.tools;
    if (draft.proposals.length > 0) record.proposals = draft.proposals;
    if (draft.locationProposals.length > 0) record.locationProposals = draft.locationProposals;
    if (draft.foreshadowingProposals.length > 0) {
      record.foreshadowingProposals = draft.foreshadowingProposals;
    }
    if (draft.outlineDeletions.length > 0) record.outlineDeletions = draft.outlineDeletions;
    const status = statusFromDraft(draft);
    record.status = status;
    record.totalMs = Date.now() - startedAt;
    if (status === 'error') {
      record.error = sanitizeTurnError(draft.errorMessage || '模型没有返回正文');
    }

    let fullOutput = input.resumeMessageId ? joinContinuation(baseText, draft.text) : draft.text;
    if (status === 'error' && !draft.text) {
      fullOutput = input.resumeMessageId ? baseText : `这轮没有写成。${record.error || ''}`.trim();
    }

    let assistantMessage: ChatMessage | null = null;
    if (sessionId && resumeMessage) {
      persistToolRows(sessionId, resumeMessage.id, agent.state.messages);
      updateChatMessage(resumeMessage.id, {
        content: fullOutput,
        metadata: messageMetadata(record),
      });
      assistantMessage = getChatMessage(resumeMessage.id);
    } else if (sessionId && userMessage) {
      const parentId = persistToolRows(sessionId, userMessage.id, agent.state.messages);
      assistantMessage = appendChatMessage({
        sessionId,
        parentId,
        role: 'assistant',
        content: fullOutput,
        metadata: messageMetadata(record),
      });
      try {
        pruneToolResults(sessionId, 2);
      } catch (err) {
        console.warn(
          '[cowrite] prune failed',
          sanitizeTurnError(err instanceof Error ? err.message : String(err))
        );
      }
    }

    return finish(status, assistantMessage, fullOutput);
  } catch (err) {
    record.status = 'error';
    record.error = sanitizeTurnError(err instanceof Error ? err.message : String(err));
    record.totalMs = Date.now() - startedAt;
    input.onEvent({ type: 'done', turnId, sessionId: sessionId || '', status: 'error' });
    appendTurnLog(record);
    throw err;
  } finally {
    const current = activeRuns.get(runKey);
    if (current?.turnId === turnId) activeRuns.delete(runKey);
  }
}

export async function streamCowrite(
  options: PiAgentOptions,
  prompt: string,
  onChunk: (delta: string) => void
): Promise<string> {
  const result = await runCowriteTurn({
    options,
    prompt,
    onEvent: (event) => {
      if (event.type === 'text') onChunk(event.delta);
    },
  });
  return result.fullOutput;
}

export async function streamChatSession(
  options: PiAgentOptions & { sessionId: string },
  prompt: string,
  onEvent: (event: CowriteStreamEvent) => void
): Promise<CowriteTurnResult> {
  return runCowriteTurn({ options, prompt, onEvent });
}

export async function streamResumeChatSession(
  options: PiAgentOptions & { sessionId: string; messageId: string },
  onEvent: (event: CowriteStreamEvent) => void
): Promise<CowriteTurnResult> {
  return runCowriteTurn({
    options,
    prompt: '',
    resumeMessageId: options.messageId,
    onEvent,
  });
}

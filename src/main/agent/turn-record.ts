import type { AgentEvent, AgentMessage } from '@earendil-works/pi-agent-core';
import type {
  CharacterProposalPayload,
  CowriteStreamEvent,
  CowriteToolTrace,
  CowriteTurnUsage,
  ForeshadowingProposalPayload,
  LocationProposalPayload,
  OutlineDeletionPayload,
} from '@shared/types/index.js';
import { isContextExceededError } from './pi-agent.js';

export interface TurnDraft {
  text: string;
  sawText: boolean;
  stopReason: string;
  errorMessage?: string;
  tools: CowriteToolTrace[];
  proposals: CharacterProposalPayload[];
  locationProposals: LocationProposalPayload[];
  foreshadowingProposals: ForeshadowingProposalPayload[];
  outlineDeletions: OutlineDeletionPayload[];
  usage: CowriteTurnUsage;
  ttftMs: number | null;
  toolStartedAt: Record<string, number>;
}

export interface TurnApplyContext {
  turnId: string;
  sessionId: string;
  startedAt: number;
  labelFor: (toolName: string) => string;
}

export interface TranscriptRow {
  role: 'assistant' | 'tool';
  content: string;
  toolCalls?: string;
  toolCallId?: string;
  toolName?: string;
  kind: 'tool_turn' | 'tool_result';
}

export function emptyTurnDraft(): TurnDraft {
  return {
    text: '',
    sawText: false,
    stopReason: 'stop',
    tools: [],
    proposals: [],
    locationProposals: [],
    foreshadowingProposals: [],
    outlineDeletions: [],
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    ttftMs: null,
    toolStartedAt: {},
  };
}

export function resetTurnDraftForRetry(draft: TurnDraft): void {
  draft.text = '';
  draft.sawText = false;
  draft.stopReason = 'stop';
  draft.errorMessage = undefined;
  draft.tools = [];
  draft.proposals = [];
  draft.locationProposals = [];
  draft.foreshadowingProposals = [];
  draft.outlineDeletions = [];
  draft.toolStartedAt = {};
}

export function sanitizeTurnError(message: string): string {
  return message
    .replace(/sk-[a-zA-Z0-9_-]{8,}/g, '[redacted]')
    .replace(/bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/api[_-]?key["']?\s*[:=]\s*["']?[^\s"',}]+/gi, 'api_key=[redacted]')
    .replace(/authorization["']?\s*[:=]\s*["']?[^\s"',}]+/gi, 'authorization=[redacted]')
    .slice(0, 500);
}

export function shouldRetryForContext(
  stopReason: string,
  errorMessage: string | undefined,
  alreadyRetried: boolean
): boolean {
  if (alreadyRetried || stopReason !== 'error') return false;
  return isContextExceededError(errorMessage);
}

export function stripPausedMarker(content: string): string {
  return content
    .replace(/\n*\s*（创作者已暂停推演）\s*$/g, '')
    .replace(/\n*\s*（推演已由创作者暂停）\s*$/g, '')
    .replace(/\n*\s*\*\[创作者已暂停推演\]\*\s*$/g, '')
    .replace(/\n*\s*\*\[已取消\]\*\s*$/g, '')
    .trim();
}

export function continuationInstruction(baseText: string): string {
  return `请从已写正文的末尾接着写，不要重复已写内容。已写正文：\n${baseText}`;
}

export function joinContinuation(baseText: string, addition: string): string {
  if (!addition) return baseText;
  const endsWithTerminal = /[。？！…\n”」』]$/.test(baseText);
  const startsWithNewline = /^\s*[\r\n]/.test(addition);
  const glue = endsWithTerminal && !startsWithNewline ? '\n\n' : '';
  return baseText + glue + addition;
}

export function isPausedMetadata(metadata: unknown): boolean {
  if (!metadata) return false;
  let record: Record<string, unknown> | null = null;
  if (typeof metadata === 'string') {
    try {
      const parsed = JSON.parse(metadata) as unknown;
      if (parsed && typeof parsed === 'object') record = parsed as Record<string, unknown>;
    } catch {
      record = null;
    }
  } else if (typeof metadata === 'object') {
    record = metadata as Record<string, unknown>;
  }
  if (!record) return false;
  if (record.isPaused === true) return true;
  const turn = record.turn;
  return Boolean(
    turn && typeof turn === 'object' && (turn as { status?: string }).status === 'paused'
  );
}

function readText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const block of content) {
    if (
      block &&
      typeof block === 'object' &&
      'type' in block &&
      block.type === 'text' &&
      'text' in block &&
      typeof block.text === 'string'
    ) {
      parts.push(block.text);
    }
  }
  return parts.join('');
}

function readToolCalls(content: unknown): Array<{ id: string; name: string }> {
  if (!Array.isArray(content)) return [];
  const calls: Array<{ id: string; name: string }> = [];
  for (const block of content) {
    if (
      block &&
      typeof block === 'object' &&
      'type' in block &&
      block.type === 'toolCall' &&
      'id' in block &&
      'name' in block
    ) {
      calls.push({ id: String(block.id), name: String(block.name) });
    }
  }
  return calls;
}

export function planToolRows(messages: AgentMessage[]): TranscriptRow[] {
  let skippedUser = false;
  const rows: TranscriptRow[] = [];
  for (const message of messages) {
    if (message.role === 'user') {
      if (!skippedUser) skippedUser = true;
      continue;
    }
    if (message.role === 'assistant') {
      const calls = readToolCalls(message.content);
      if (calls.length === 0) continue;
      rows.push({
        role: 'assistant',
        kind: 'tool_turn',
        content: readText(message.content),
        toolCalls: JSON.stringify(calls),
      });
      continue;
    }
    if (message.role === 'toolResult') {
      rows.push({
        role: 'tool',
        kind: 'tool_result',
        content: readText(message.content),
        toolCallId: message.toolCallId,
        toolName: message.toolName,
      });
    }
  }
  return rows;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object') return value as Record<string, unknown>;
  return null;
}

export function proposalFromToolResult(
  result: unknown
): CowriteStreamEvent | null {
  const root = asRecord(result);
  const details = asRecord(root?.details);
  if (!details) return null;
  const action = details.action;
  if (action === 'open_proposal_modal') {
    const proposal = asRecord(asRecord(details.proposal)?.proposal);
    if (!proposal) return null;
    return {
      type: 'proposal',
      turnId: '',
      sessionId: '',
      kind: 'character',
      payload: proposal as unknown as CharacterProposalPayload,
    };
  }
  if (action === 'open_location_proposal_modal') {
    const proposal = asRecord(asRecord(details.proposal)?.proposal);
    if (!proposal) return null;
    return {
      type: 'proposal',
      turnId: '',
      sessionId: '',
      kind: 'location',
      payload: proposal as unknown as LocationProposalPayload,
    };
  }
  if (action === 'open_foreshadowing_proposal' && asRecord(details.payload)) {
    return {
      type: 'proposal',
      turnId: '',
      sessionId: '',
      kind: 'foreshadowing',
      payload: details.payload as ForeshadowingProposalPayload,
    };
  }
  if (action === 'open_outline_delete' && asRecord(details.payload)) {
    return {
      type: 'proposal',
      turnId: '',
      sessionId: '',
      kind: 'outline_delete',
      payload: details.payload as OutlineDeletionPayload,
    };
  }
  return null;
}

function addUsage(target: CowriteTurnUsage, usage: unknown): void {
  const record = asRecord(usage);
  if (!record) return;
  const read = (key: keyof CowriteTurnUsage) =>
    typeof record[key] === 'number' ? (record[key] as number) : 0;
  target.input += read('input');
  target.output += read('output');
  target.cacheRead += read('cacheRead');
  target.cacheWrite += read('cacheWrite');
}

function toolSummary(result: unknown, isError: boolean): string {
  const text = sanitizeTurnError(readText(asRecord(result)?.content) || (isError ? '失败' : '完成'));
  return text.replace(/\s+/g, ' ').slice(0, 80);
}

export function applyAgentEvent(
  draft: TurnDraft,
  event: AgentEvent,
  ctx: TurnApplyContext
): CowriteStreamEvent[] {
  const emitted: CowriteStreamEvent[] = [];
  if (event.type === 'message_update' && event.assistantMessageEvent.type === 'text_delta') {
    const delta = event.assistantMessageEvent.delta;
    if (!draft.sawText) {
      draft.sawText = true;
      draft.ttftMs = Date.now() - ctx.startedAt;
    }
    draft.text += delta;
    emitted.push({ type: 'text', turnId: ctx.turnId, sessionId: ctx.sessionId, delta });
    return emitted;
  }

  if (event.type === 'tool_execution_start') {
    draft.toolStartedAt[event.toolCallId] = Date.now();
    emitted.push({
      type: 'tool',
      turnId: ctx.turnId,
      sessionId: ctx.sessionId,
      label: ctx.labelFor(event.toolName),
      phase: 'start',
    });
    return emitted;
  }

  if (event.type === 'tool_execution_end') {
    const started = draft.toolStartedAt[event.toolCallId] ?? Date.now();
    draft.tools.push({
      name: event.toolName,
      toolCallId: event.toolCallId,
      durationMs: Math.max(0, Date.now() - started),
      isError: event.isError,
      summary: toolSummary(event.result, event.isError),
    });
    emitted.push({
      type: 'tool',
      turnId: ctx.turnId,
      sessionId: ctx.sessionId,
      label: ctx.labelFor(event.toolName),
      phase: 'end',
    });
    const proposal = proposalFromToolResult(event.result);
    if (proposal && proposal.type === 'proposal') {
      const stamped = { ...proposal, turnId: ctx.turnId, sessionId: ctx.sessionId };
      emitted.push(stamped);
      if (stamped.kind === 'character') draft.proposals.push(stamped.payload as CharacterProposalPayload);
      if (stamped.kind === 'location') draft.locationProposals.push(stamped.payload as LocationProposalPayload);
      if (stamped.kind === 'foreshadowing') {
        draft.foreshadowingProposals.push(stamped.payload as ForeshadowingProposalPayload);
      }
      if (stamped.kind === 'outline_delete') {
        draft.outlineDeletions.push(stamped.payload as OutlineDeletionPayload);
      }
    }
    return emitted;
  }

  if (event.type === 'message_end' && event.message.role === 'assistant') {
    draft.stopReason = event.message.stopReason;
    draft.errorMessage = event.message.errorMessage;
    addUsage(draft.usage, event.message.usage);
  }

  return emitted;
}

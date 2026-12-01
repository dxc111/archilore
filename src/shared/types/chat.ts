// ============================================================================
// Archilore — 共享类型：会话历史、DAG 消息树与实体提议
// ============================================================================

import type { AxiomCategory, LoreScope } from './project.js';
import type { LocationProposalPayload } from './location.js';

export type ChatRole = 'user' | 'assistant' | 'system' | 'tool';

export type ChatSessionType = 'cowrite' | 'brainstorm' | 'audit' | 'chat';

/**
 * 会话元数据结构
 */
export interface ChatSession {
  id: string;
  projectId: string;
  nodeId?: string | null;
  title: string;
  sessionType: ChatSessionType;
  activeMessageId?: string | null;
  contextSummary: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * 消息节点（支持 DAG 分支树状结构）
 */
export interface ChatMessage {
  id: string;
  sessionId: string;
  parentId?: string | null;
  role: ChatRole;
  content: string;
  toolCalls?: string | null;
  toolCallId?: string | null;
  tokensCount: number;
  isPruned: number; // 0=原始完整, 1=已执行 ToolResult 剪枝
  metadata?: Record<string, unknown> | string;
  createdAt: string;
}

/**
 * 角色提议卡荷载（用于会话中自动识别并提议新角色）
 */
export interface CharacterProposalPayload {
  name: string;
  aliases: string[];
  role: 'protagonist' | 'antagonist' | 'supporting' | 'minor';
  summary: string;
  appearance: string;
  visualAnchorPrompt: string;
  personality: string[];
  backstory?: string;
  motivation: string;
  weaknesses?: string[];
  abilities?: Array<{ name: string; description: string }>;
  constraints?: string[];
  relationToActiveCharacters?: Array<{
    targetCharacterName: string;
    relationType: string;
    description: string;
  }>;
}

/**
 * 实体消歧结果
 */
export interface CharacterProposalResult {
  usedFallback?: boolean;
  fallbackReason?: string;
  proposal: CharacterProposalPayload;
  existingMatch?: {
    id: string;
    name: string;
    matchType: 'exact_name' | 'alias' | 'fuzzy';
  };
  isNew: boolean;
}

/**
 * 规则草案结构
 */
export interface AxiomProposalPayload {
  title: string;
  content: string;
  category: AxiomCategory;
  scope?: LoreScope;
}

/**
 * 规则消歧与草案结果
 */
export interface AxiomProposalResult {
  proposal: AxiomProposalPayload;
  existingMatch?: {
    id: string;
    title: string;
    matchType: 'exact_title' | 'fuzzy';
  };
  isNew: boolean;
}

/**
 * 会话向长期记忆代谢产物
 */
export interface ForeshadowingProposalPayload {
  nodeId: string;
  action: 'plant' | 'payoff';
  description: string;
  linkedForeshadowId?: string;
}

export interface OutlineDeletionPayload {
  nodeId: string;
  title: string;
}

export type CowriteTurnStatus = 'completed' | 'paused' | 'error';

export interface CowriteTurnUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface CowriteToolTrace {
  name: string;
  toolCallId: string;
  durationMs: number;
  isError: boolean;
  summary: string;
}

/** 伴写本轮的任务；缺省时由后端按入口推断（有选段为改写，否则为对话）。 */
export type CowriteMode =
  | 'chat'
  | 'draft'
  | 'rewrite'
  | 'plan'
  | 'expand'
  | 'brainstorm'
  | 'ask'
  | 'check'
  | 'read'
  | 'reconcile';

/** 光标在本章纯文本中的位置。offset 为 UTF-16 偏移，段落之间是一个空行。 */
export interface CowriteCursor {
  nodeId: string;
  offset: number;
  /** 光标前最多 32 个字，用于在已保存正文里重新找到光标 */
  quoteBefore: string;
}

/** 稿纸上的原文。已保存正文和光标对不上时，后端改用这段文字。 */
export interface CowriteFallbackWindow {
  before: string;
  after: string;
}

/** 随伴写请求发送的结构化材料：作者原话之外，不再把正文拼进 prompt。 */
export interface CowriteRequestContext {
  mode?: CowriteMode;
  selection?: { text: string };
  cursor?: CowriteCursor;
  fallbackWindow?: CowriteFallbackWindow;
  attachedLoreIds?: string[];
}

export interface CowriteSendData extends CowriteRequestContext {
  sessionId: string;
  projectId: string;
  activeNodeId?: string;
  prompt: string;
  provider?: string;
  modelId?: string;
}

/** 这一轮带上和没带上的材料，按层记录（见 docs/specs/AI_DESIGN.md §4.4）。 */
export interface CowritePacketItem {
  kind: string;
  id?: string;
  label: string;
  reason?: string;
}

export interface CowritePacketLayer {
  layer: string;
  included: CowritePacketItem[];
  omitted: CowritePacketItem[];
  estimatedTokens: number;
}

export interface CowritePacketProvenance {
  profile: 'short' | 'long' | 'ultra';
  tier: 'lean' | 'standard' | 'full';
  level: number;
  mode: CowriteMode;
  layers: CowritePacketLayer[];
  fetched: Array<{ tool: string; label: string }>;
  skills: Array<{ name: string; mode: 'always' | 'auto' }>;
  usedUnsavedText: boolean;
  estimatedInput: number;
  actualInput?: number | null;
  ambiguousNames: string[];
}

export interface CowriteTurnRecord {
  turnId: string;
  provider: string;
  modelId: string;
  ttftMs: number | null;
  totalMs: number;
  usage: CowriteTurnUsage;
  tools: CowriteToolTrace[];
  omissions: string[];
  mode?: CowriteMode;
  packet?: CowritePacketProvenance;
  contextLevel?: number;
  retriedAfterContextExceeded: boolean;
  status: CowriteTurnStatus;
  error?: string;
  proposals?: CharacterProposalPayload[];
  locationProposals?: LocationProposalPayload[];
  foreshadowingProposals?: ForeshadowingProposalPayload[];
  outlineDeletions?: OutlineDeletionPayload[];
  /** 草稿里检出的常见套话，作者插入前参考 */
  cliches?: Array<{ text: string; suggestion: string }>;
}

export interface CowriteMessageMetadata {
  kind?: 'tool_turn' | 'tool_result';
  omissions?: string[];
  proposals?: CharacterProposalPayload[];
  locationProposals?: LocationProposalPayload[];
  foreshadowingProposals?: ForeshadowingProposalPayload[];
  outlineDeletions?: OutlineDeletionPayload[];
  retriedAfterContextExceeded?: boolean;
  isPaused?: boolean;
  toolLabel?: string;
  turn?: CowriteTurnRecord;
}

export type CowriteStreamEvent =
  | { type: 'text'; turnId: string; sessionId: string; delta: string }
  | { type: 'reset'; turnId: string; sessionId: string; reason: 'context_retry' }
  | { type: 'tool'; turnId: string; sessionId: string; label: string; phase: 'start' | 'end' }
  | { type: 'proposal'; turnId: string; sessionId: string; kind: 'character'; payload: CharacterProposalPayload }
  | { type: 'proposal'; turnId: string; sessionId: string; kind: 'location'; payload: LocationProposalPayload }
  | { type: 'proposal'; turnId: string; sessionId: string; kind: 'foreshadowing'; payload: ForeshadowingProposalPayload }
  | { type: 'proposal'; turnId: string; sessionId: string; kind: 'outline_delete'; payload: OutlineDeletionPayload }
  | { type: 'done'; turnId: string; sessionId: string; status: CowriteTurnStatus; error?: string | null };

export interface CowriteTurnResult {
  status: CowriteTurnStatus;
  userMessage: ChatMessage | null;
  assistantMessage: ChatMessage | null;
  fullOutput: string;
  turn: CowriteTurnRecord;
}

/**
 * 会话向长期记忆代谢产物。plantedForeshadowing 只是候选，确认后才写入伏笔表。
 */
export interface MetabolismResult {
  sessionId: string;
  summary: string;
  keyEvents: string[];
  characterStateChanges: Array<{ characterName: string; change: string }>;
  relationshipChanges: Array<{ sourceName: string; targetName: string; change: string }>;
  plantedForeshadowing: Array<{ description: string }>;
}

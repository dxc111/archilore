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

export interface CowriteTurnRecord {
  turnId: string;
  provider: string;
  modelId: string;
  ttftMs: number | null;
  totalMs: number;
  usage: CowriteTurnUsage;
  tools: CowriteToolTrace[];
  omissions: string[];
  retriedAfterContextExceeded: boolean;
  status: CowriteTurnStatus;
  error?: string;
  proposals?: CharacterProposalPayload[];
  locationProposals?: LocationProposalPayload[];
  foreshadowingProposals?: ForeshadowingProposalPayload[];
  outlineDeletions?: OutlineDeletionPayload[];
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

// ============================================================================
// Archilore — 共享类型：会话历史、DAG 消息树与实体提议
// ============================================================================

import type { AxiomCategory } from './project.js';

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
  metadata?: Record<string, any> | string;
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
  proposal: CharacterProposalPayload;
  existingMatch?: {
    id: string;
    name: string;
    matchType: 'exact_name' | 'alias' | 'fuzzy';
  };
  isNew: boolean;
}

/**
 * 世界观公理与法则草案结构
 */
export interface AxiomProposalPayload {
  title: string;
  content: string;
  category: AxiomCategory;
  scope?: 'universe' | 'project';
}

/**
 * 公理消歧与草案结果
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
export interface MetabolismResult {
  sessionId: string;
  summary: string;
  keyEvents: string[];
  characterStateChanges: Array<{ characterName: string; change: string }>;
  relationshipChanges: Array<{ sourceName: string; targetName: string; change: string }>;
  plantedForeshadowing: Array<{ description: string }>;
}

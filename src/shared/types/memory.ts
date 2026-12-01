// ============================================================================
// Archilore — 共享类型：设定条目、随章状态、待确认提议与整理前情
// ============================================================================

/** 伴写是否带上这条设定：总是 / 本轮提到时 / 从不 */
export type ContextMode = 'always' | 'auto' | 'never';

export type LoreEntryKind = 'faction' | 'item' | 'term' | 'power' | 'custom';

export const LORE_ENTRY_KIND_LABELS: Record<LoreEntryKind, string> = {
  faction: '势力',
  item: '物品',
  term: '术语',
  power: '力量体系',
  custom: '其他设定',
};

export const CONTEXT_MODE_LABELS: Record<ContextMode, string> = {
  always: '总是带上',
  auto: '提到时带上',
  never: '从不带上',
};

export interface LoreEntry {
  id: string;
  projectId: string;
  scope: 'project' | 'series';
  kind: LoreEntryKind;
  name: string;
  aliases: string[];
  summary: string;
  body: string;
  fields: Record<string, string>;
  contextMode: ContextMode;
  createdAt: string;
  updatedAt: string;
}

export interface LoreEntryInput {
  id?: string;
  projectId?: string;
  scope?: 'project' | 'series';
  kind?: LoreEntryKind;
  name?: string;
  aliases?: string[];
  summary?: string;
  body?: string;
  fields?: Record<string, string>;
  contextMode?: ContextMode;
}

export type StateSubjectKind = 'character' | 'location' | 'entry' | 'relationship';

/** 某条设定从某一章起，某一面变成什么 */
export interface LoreState {
  id: string;
  nodeId: string;
  nodeTitle: string;
  aspect: string;
  value: string;
  source: 'author' | 'proposal';
  createdAt: string;
}

export interface LoreStateInput {
  subjectKind: StateSubjectKind;
  subjectId: string;
  nodeId: string;
  aspect: string;
  value: string;
}

export type ProposalKind =
  | 'character'
  | 'location'
  | 'entry'
  | 'state'
  | 'relationship'
  | 'thread'
  | 'thread_touch'
  | 'summary'
  | 'premise'
  | 'beats'
  | 'beat_status'
  | 'outline_change'
  | 'outline_delete';

export interface Proposal {
  id: string;
  projectId: string;
  kind: ProposalKind;
  payload: Record<string, unknown>;
  sourceKind: 'session' | 'distill' | 'import' | 'expand' | 'reconcile';
  sourceId: string | null;
  nodeId: string | null;
  groupId?: string | null;
  baseHash?: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export type WritingSkillMode = 'always' | 'auto';

/** 写作技法：只有指令与参考文本，不含脚本 */
export interface WritingSkill {
  name: string;
  description: string;
  body: string;
  files: string[];
  builtin: boolean;
  /** 这本书的启用方式；未启用为 null */
  mode: WritingSkillMode | null;
}

export interface SkillImportReport {
  skill: WritingSkill | null;
  ignored: string[];
}

export interface BackfillEstimate {
  chapters: number;
  /** 从没整理过的章节 */
  missing: number;
  /** 有摘要、但正文改过还没更新的章节 */
  stale: number;
  estimatedTokens: number;
  running: boolean;
}

export interface BackfillProgress {
  projectId: string;
  done?: number;
  total?: number;
  current?: string;
  finished: boolean;
  report?: { done: number; total: number; cancelled: boolean };
  error?: string;
}

export interface MemoryUpdatedEvent {
  projectId: string;
  nodeId: string;
  ok: boolean;
  report?: { proposals?: number; newNames?: number; usedFallback?: boolean };
  error?: string;
}

export interface RollingSummary {
  nodeId: string;
  nodeTitle: string;
  summary: string;
  brief: string;
  source: 'chapter_text' | 'author';
  stale: boolean;
  level: string;
}

export interface ManuscriptSearchHit {
  nodeId: string;
  nodeTitle: string;
  ord: number;
  text: string;
  matchCount: number;
}

export interface ManuscriptSearchResult {
  hits: ManuscriptSearchHit[];
  totalHits: number;
  totalMatches: number;
  truncated: boolean;
}

export interface ManuscriptReplaceChapterResult {
  nodeId: string;
  nodeTitle: string;
  replacements: number;
  wordCount: number;
}

export interface ManuscriptReplaceResult {
  totalReplacements: number;
  chaptersChanged: number;
  chapters: ManuscriptReplaceChapterResult[];
}

export type SnapshotReason = 'manual' | 'finalize' | 'rewrite' | 'replace' | 'restore';

export interface ChapterSnapshotMeta {
  id: string;
  nodeId: string;
  label: string;
  reason: SnapshotReason;
  wordCount: number;
  proseHash: string;
  createdAt: string;
  preview: string;
  deduplicated?: boolean;
}

export interface ChapterSnapshotDetail {
  id: string;
  nodeId: string;
  label: string;
  reason: SnapshotReason;
  wordCount: number;
  proseHash: string;
  createdAt: string;
  prose: string;
  blocks: unknown[];
}

// ============================================================================
// Archilore — 共享类型：汇总导出
// ============================================================================

export type {
  Series,
  SeriesSettings,
  LoreScope,
  Project,
  ProjectTemplate,
  Axiom,
  AxiomCategory,
  ProjectSettings,
  ExportDefaults,
  WritingStyleProfile,
} from './project.js';

export type {
  Character,
  CharacterRole,
  PortraitAsset,
  Ability,
  Relationship,
  RelationshipType,
  CharacterState,
  VoiceConfig,
} from './character.js';

export type {
  OutlineTree,
  OutlineNode,
  OutlineLevel,
  NodeStatus,
  Foreshadowing,
  ContentBlock,
  BlockType,
} from './outline.js';

export type {
  WizardOutput,
  AuditResult,
  AuditViolation,
} from './agent.js';

export type {
  ExportTask,
  ExportFormat,
  ExportScope,
  ExportOptions,
  EpubExportOptions,
  PrintPdfExportOptions,
  FdxExportOptions,
  ExportStatus,
} from './export.js';

export type {
  HookCategory,
  HookImportance,
  HookStatus,
  HookBreadcrumb,
  PlotHook,
  CreateHookInput,
  UpdateHookInput,
} from './hook.js';

export type {
  PacingStage,
  ChapterPacingMetric,
  WarningType,
  PacingWarning,
  PacingAnalysisReport,
} from './pacing.js';

export type {
  DeAiIssueCategory,
  DeAiIssue,
  DeAiLintResult,
  DeAiPolishStyle,
  DeAiRewriteOptions,
  DeAiRewriteResult,
} from './de-ai.js';

export type {
  BookBrandingCandidate,
  GenerateBrandingInput,
  GenerateBrandingOutput,
  ChapterTitleCandidate,
  GenerateChapterTitlesInput,
  GenerateChapterTitlesOutput,
} from './branding.js';

export type {
  ChatRole,
  ChatSessionType,
  ChatSession,
  ChatMessage,
  CharacterProposalPayload,
  CharacterProposalResult,
  AxiomProposalPayload,
  AxiomProposalResult,
  MetabolismResult,
  ForeshadowingProposalPayload,
  OutlineDeletionPayload,
  CowriteTurnStatus,
  CowriteTurnUsage,
  CowriteToolTrace,
  CowriteTurnRecord,
  CowriteMessageMetadata,
  CowriteStreamEvent,
  CowriteTurnResult,
  CowriteMode,
  CowriteCursor,
  CowriteFallbackWindow,
  CowriteRequestContext,
  CowriteSendData,
  CowritePacketItem,
  CowritePacketLayer,
  CowritePacketProvenance,
} from './chat.js';

export type {
  Location,
  LocationType,
  LocationProposalPayload,
  LocationProposalResult,
  ExtractedEntitiesResult,
} from './location.js';
export { LOCATION_TYPE_LABELS } from './location.js';

export type {
  ParsedChapterPreview,
  ParsedVolumePreview,
  TxtAnalysisResult,
  ImportTxtOptions,
} from './import.js';

export type {
  NamingCategory,
  NamingRequestPayload,
  NamingCandidate,
  NamingResult,
} from './naming.js';

export type {
  ContextMode,
  LoreEntryKind,
  LoreEntry,
  LoreEntryInput,
  StateSubjectKind,
  LoreState,
  LoreStateInput,
  ProposalKind,
  Proposal,
  BackfillEstimate,
  BackfillProgress,
  MemoryUpdatedEvent,
  RollingSummary,
  ManuscriptSearchHit,
  ManuscriptSearchResult,
  ManuscriptReplaceChapterResult,
  ManuscriptReplaceResult,
  SnapshotReason,
  ChapterSnapshotMeta,
  ChapterSnapshotDetail,
  WritingSkill,
  WritingSkillMode,
  SkillImportReport,
} from './memory.js';
export { LORE_ENTRY_KIND_LABELS, CONTEXT_MODE_LABELS } from './memory.js';

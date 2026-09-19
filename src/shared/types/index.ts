// ============================================================================
// ArchiLore — 共享类型：汇总导出
// ============================================================================

export type {
  Workspace,
  Project,
  ProjectTemplate,
  Axiom,
  AxiomCategory,
  ProjectSettings,
  ExportDefaults,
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
  L0AxiomContext,
  L1KnowledgeGraph,
  KnowledgeEntity,
  KnowledgeRelation,
  UnresolvedForeshadowing,
  L2RollingSummary,
  L3WorkspaceMemory,
  ActiveCharacterContext,
  LocationContext,
  AssembledPrompt,
  PromptMessage,
} from './memory.js';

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
  LatexExportOptions,
  ExportStatus,
} from './export.js';



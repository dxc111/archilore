import type {
  Series,
  LoreScope,
  Project,
  Axiom,
  AxiomCategory,
  Character,
  Location,
  CharacterProposalResult,
  LocationProposalResult,
  AxiomProposalResult,
  ExtractedEntitiesResult,
  OutlineNode,
  ContentBlock,
  AuditResult,
  PlotHook,
  CreateHookInput,
  UpdateHookInput,
  ChapterPacingMetric,
  PacingAnalysisReport,
  DeAiLintResult,
  DeAiRewriteOptions,
  DeAiRewriteResult,
  GenerateBrandingInput,
  GenerateBrandingOutput,
  GenerateChapterTitlesInput,
  GenerateChapterTitlesOutput,
  TxtAnalysisResult,
  ImportTxtOptions,
  ChatSession,
  ChatMessage,
  CowriteStreamEvent,
  CowriteTurnResult,
  CowriteSendData,
  LoreEntry,
  LoreEntryInput,
  StateSubjectKind,
  LoreState,
  LoreStateInput,
  Proposal,
  BackfillEstimate,
  BackfillProgress,
  MemoryUpdatedEvent,
  RollingSummary,
  ManuscriptSearchResult,
  ManuscriptReplaceResult,
  SnapshotReason,
  ChapterSnapshotMeta,
  ChapterSnapshotDetail,
  WritingSkill,
  WritingSkillMode,
  SkillImportReport,
  NamingRequestPayload,
  NamingResult,
  WizardOutput,
} from '@shared/types/index.js';
import type { ModelMeta } from '@shared/models.js';

export interface FileDialogOptions {
  title?: string;
  defaultPath?: string;
  filters?: { name: string; extensions: string[] }[];
  properties?: ('openFile' | 'multiSelections' | 'openDirectory')[];
}

export interface WindowApi {
  series: {
    list: () => Promise<Series[]>;
    /** `projectIds` 中的书在同一步移入新系列 */
    create: (data: Partial<Series>, projectIds?: string[]) => Promise<Series>;
    update: (data: Partial<Series> & { id: string }) => Promise<Series>;
    /** 解散系列：书变回单本，保留系列文风的副本 */
    delete: (id: string) => Promise<{ success: boolean }>;
  };
  /** 整个作品库导出为普通文件夹 */
  vault: {
    getPath: () => Promise<string>;
    setPath: (customPath?: string) => Promise<string | null>;
    reveal: () => Promise<string>;
    sync: () => Promise<{ success: boolean; path: string; filesCount: number }>;
  };
  project: {
    create: (data: Partial<Project>) => Promise<Project>;
    open: (id: string) => Promise<(Project & { axioms: Axiom[] }) | null>;
    /** 书架上的全部书 */
    list: () => Promise<Project[]>;
    /** 加入系列，或以 null 移出系列 */
    setSeries: (projectId: string, seriesId: string | null) => Promise<Project>;
    save: (data: Partial<Project>) => Promise<Project>;
    delete: (id: string) => Promise<{ success: boolean }>;
    trash: (id: string) => Promise<{ success: boolean }>;
    trashList: () => Promise<Project[]>;
    restore: (id: string) => Promise<{ success: boolean }>;
    destroy: (id: string) => Promise<{ success: boolean }>;
    clearTrash: () => Promise<{ success: boolean; count: number }>;
    importTxtAnalyze: (filePath: string) => Promise<TxtAnalysisResult>;
    importTxtExecute: (options: ImportTxtOptions) => Promise<Project>;
  };
  mention: {
    list: (projectId: string) => Promise<
      Array<{
        id: string;
        projectId: string;
        nodeId: string | null;
        name: string;
        note: string;
        status: string;
      }>
    >;
    dismiss: (id: string) => Promise<{ success: boolean }>;
    note: (data: { projectId: string; nodeId?: string | null; name: string }) => Promise<{
      success: boolean;
      mention: { id: string; name: string } | null;
    }>;
  };
  outline: {
    load: (projectId: string) => Promise<{ roots: OutlineNode[]; projectId: string }>;
    createNode: (data: Partial<OutlineNode>) => Promise<OutlineNode>;
    updateNode: (data: Partial<OutlineNode> & { id: string }) => Promise<OutlineNode>;
    deleteNode: (nodeId: string) => Promise<{ success: boolean; deletedCount?: number }>;
    trashNode: (nodeId: string) => Promise<{ success: boolean; deletedCount?: number }>;
    trashList: (
      projectId?: string
    ) => Promise<(OutlineNode & { projectName?: string; parentTitle?: string })[]>;
    restoreNode: (nodeId: string) => Promise<{ success: boolean; restoredCount?: number }>;
    destroyNode: (nodeId: string) => Promise<{ success: boolean; destroyedCount?: number }>;
    clearTrash: (projectId?: string) => Promise<{ success: boolean; count: number }>;
    moveNode: (data: unknown) => Promise<unknown>;
    reorder: (
      projectId: string,
      nodeId: string,
      targetParentId: string | null,
      targetIndex: number
    ) => Promise<{ roots: OutlineNode[]; projectId: string }>;
  };
  character: {
    list: (projectId: string) => Promise<Character[]>;
    create: (data: Partial<Character> & { projectId: string }) => Promise<Character>;
    update: (data: Partial<Character> & { id: string }) => Promise<Character>;
    delete: (id: string) => Promise<{ success: boolean }>;
    search: (projectId: string, query: string) => Promise<Character[]>;
    toggleScope: (id: string) => Promise<Character>;
  };
  location: {
    list: (projectId: string) => Promise<Location[]>;
    create: (data: Partial<Location> & { projectId: string }) => Promise<Location>;
    update: (data: Partial<Location> & { id: string }) => Promise<Location>;
    delete: (id: string) => Promise<{ success: boolean }>;
    toggleScope: (id: string) => Promise<Location>;
  };
  relationship: {
    list: (projectId: string) => Promise<
      Array<{
        id: string;
        sourceId: string;
        targetId: string;
        type: string;
        description?: string;
        affinity?: number;
        strength?: number;
      }>
    >;
  };
  axiom: {
    list: (projectId: string) => Promise<Axiom[]>;
    create: (data: Partial<Axiom> & { projectId: string }) => Promise<Axiom>;
    update: (data: Partial<Axiom> & { id: string }) => Promise<Axiom>;
    delete: (id: string) => Promise<{ success: boolean }>;
    toggleScope: (id: string) => Promise<Axiom>;
  };
  content: {
    loadBlocks: (projectId: string, nodeId: string) => Promise<ContentBlock[]>;
    saveBlocks: (
      projectId: string,
      nodeId: string,
      blocks: ContentBlock[]
    ) => Promise<{ success: boolean; totalWordCount: number; hash: string }>;
  };
  thread: {
    list: (projectId: string) => Promise<PlotHook[]>;
    create: (input: CreateHookInput) => Promise<{ success: boolean; id: string }>;
    update: (input: UpdateHookInput) => Promise<{ success: boolean }>;
    delete: (id: string) => Promise<{ success: boolean }>;
    addBreadcrumb: (
      id: string,
      nodeId: string,
      note: string
    ) => Promise<{ success: boolean; breadcrumbs: PlotHook['breadcrumbs'] }>;
    resolve: (
      id: string,
      resolvedNodeId: string,
      notes?: string
    ) => Promise<{ success: boolean }>;
  };
  entries: {
    list: (projectId: string) => Promise<LoreEntry[]>;
    create: (data: LoreEntryInput) => Promise<LoreEntry>;
    update: (data: LoreEntryInput) => Promise<LoreEntry>;
    delete: (id: string) => Promise<{ success: boolean }>;
  };
  states: {
    list: (projectId: string, subjectKind: StateSubjectKind, subjectId: string) => Promise<LoreState[]>;
    add: (projectId: string, data: LoreStateInput) => Promise<{ id: string }>;
    delete: (id: string) => Promise<{ success: boolean }>;
    asOf: (
      projectId: string,
      subjectKind: StateSubjectKind,
      asOf?: string | null
    ) => Promise<Record<string, Record<string, string>>>;
  };
  proposals: {
    list: (projectId: string, status?: Proposal['status']) => Promise<Proposal[]>;
    accept: (id: string, edited?: Record<string, unknown>) => Promise<{ success: boolean; result: unknown }>;
    reject: (id: string) => Promise<{ success: boolean }>;
  };
  skills: {
    list: (projectId?: string) => Promise<WritingSkill[]>;
    import: (path: string) => Promise<SkillImportReport>;
    remove: (name: string) => Promise<boolean>;
    setMode: (projectId: string, name: string, mode: WritingSkillMode | 'off') => Promise<{ success: boolean }>;
  };
  memory: {
    listSummaries: (projectId: string) => Promise<RollingSummary[]>;
    saveAuthorSummary: (projectId: string, nodeId: string, summary: string) => Promise<{ success: boolean }>;
    backfillEstimate: (projectId: string) => Promise<BackfillEstimate>;
    backfillStart: (projectId: string) => Promise<{ started: boolean; running?: boolean }>;
    backfillCancel: (projectId: string) => Promise<{ success: boolean }>;
    onBackfill: (callback: (event: BackfillProgress) => void) => () => void;
    onUpdated: (callback: (event: MemoryUpdatedEvent) => void) => () => void;
  };
  manuscript: {
    search: (projectId: string, query: string, limit?: number) => Promise<ManuscriptSearchResult>;
    replace: (
      projectId: string,
      find: string,
      replace: string,
      nodeIds: string[]
    ) => Promise<ManuscriptReplaceResult>;
  };
  snapshots: {
    list: (projectId: string, nodeId: string) => Promise<ChapterSnapshotMeta[]>;
    create: (
      projectId: string,
      nodeId: string,
      reason?: SnapshotReason,
      label?: string
    ) => Promise<ChapterSnapshotMeta>;
    get: (projectId: string, snapshotId: string) => Promise<ChapterSnapshotDetail>;
    restore: (
      projectId: string,
      nodeId: string,
      snapshotId: string
    ) => Promise<{ success: boolean; totalWordCount: number; restoredSnapshotId: string }>;
    delete: (id: string) => Promise<{ success: boolean }>;
  };
  pacing: {
    analyzeProject: (projectId: string) => Promise<PacingAnalysisReport>;
    evaluateChapter: (data: {
      chapterId: string;
      chapterTitle: string;
      order: number;
      text: string;
    }) => Promise<ChapterPacingMetric>;
  };
  deAi: {
    lint: (text: string) => Promise<DeAiLintResult>;
    rewrite: (options: DeAiRewriteOptions) => Promise<DeAiRewriteResult>;
  };
  agent: {
    audit: (data: {
      projectId: string;
      text: string;
      /** 当前章节：设定状态按“截至本章”核对 */
      nodeId?: string;
      provider?: string;
      modelId?: string;
    }) => Promise<AuditResult>;
    wizard: (data: {
      prompt?: string;
      provider?: string;
      modelId?: string;
      seriesId?: string | null;
      template?: string;
      draft?: WizardOutput;
      selection?: { axioms: boolean; protagonist: boolean; outline: boolean };
    }) => Promise<{ projectId?: string; projectName?: string; draft?: WizardOutput }>;
    generateBranding: (
      data: GenerateBrandingInput
    ) => Promise<GenerateBrandingOutput>;
    generateChapterTitles: (
      data: GenerateChapterTitlesInput
    ) => Promise<GenerateChapterTitlesOutput>;
    generateCharacter: (data: {
      projectId: string;
      prompt?: string;
      provider?: string;
      modelId?: string;
    }) => Promise<CharacterProposalResult>;
    generateLocation: (data: {
      projectId: string;
      prompt?: string;
      provider?: string;
      modelId?: string;
    }) => Promise<LocationProposalResult>;
    generateAxiom: (data: {
      projectId: string;
      prompt?: string;
      category?: AxiomCategory;
      scope?: LoreScope;
      provider?: string;
      modelId?: string;
    }) => Promise<AxiomProposalResult>;
    extractEntities: (data: {
      projectId: string;
      text: string;
      provider?: string;
      modelId?: string;
    }) => Promise<ExtractedEntitiesResult>;
    generateNames: (payload: NamingRequestPayload) => Promise<NamingResult>;
  };
  chat: {
    listSessions: (projectId: string, nodeId?: string | null) => Promise<ChatSession[]>;
    createSession: (options: {
      projectId: string;
      nodeId?: string | null;
      title?: string;
      sessionType?: string;
    }) => Promise<ChatSession>;
    getSession: (sessionId: string) => Promise<ChatSession | null>;
    updateSession: (
      sessionId: string,
      data: { title?: string; contextSummary?: string; nodeId?: string | null }
    ) => Promise<ChatSession | null>;
    deleteSession: (sessionId: string) => Promise<boolean>;
    getActivePath: (sessionId: string) => Promise<ChatMessage[]>;
    getAllMessages: (sessionId: string) => Promise<ChatMessage[]>;
    switchBranch: (sessionId: string, messageId: string) => Promise<boolean>;
    pruneTools: (sessionId: string, keepRecentTurns?: number) => Promise<{ prunedCount: number; tokensSaved: number }>;
    sendMessage: (data: CowriteSendData) => Promise<CowriteTurnResult>;
    onStream: (callback: (event: CowriteStreamEvent) => void) => () => void;
    abortMessage: (sessionId?: string) => Promise<{ success: boolean }>;
    resumeMessage: (data: {
      sessionId: string;
      messageId: string;
      projectId: string;
      activeNodeId?: string;
      provider?: string;
      modelId?: string;
    }) => Promise<CowriteTurnResult>;
    acceptCharacterProposal: (data: {
      projectId: string;
      proposal: unknown;
    }) => Promise<Character>;
    acceptLocationProposal: (data: {
      projectId: string;
      proposal: unknown;
    }) => Promise<Location>;
    acceptForeshadowing: (data: {
      projectId: string;
      proposal: {
        nodeId: string;
        action: 'plant' | 'payoff';
        description: string;
        linkedForeshadowId?: string;
      };
    }) => Promise<{ id: string }>;
    acceptOutlineDeletion: (data: { projectId: string; nodeId: string }) => Promise<{ deleted: boolean; title: string }>;
    metabolizeSession: (sessionId: string) => Promise<{ success: boolean; digest: unknown }>;
  };
  byok: {
    saveKey: (provider: string, key: string) => Promise<{ success: boolean }>;
    getProviders: () => Promise<
      Array<{
        provider: string;
        hasKey: boolean;
        enabled: boolean;
        defaultModel?: string;
        baseUrl?: string;
      }>
    >;
    getModels: (provider?: string) => Promise<ModelMeta[]>;
    fetchRemoteModels: (provider: string) => Promise<{
      success: boolean;
      models: ModelMeta[];
      message?: string;
      count: number;
    }>;
    saveDefaultModel: (provider: string, modelId: string) => Promise<{ success: boolean }>;
    getDefaultModel: (provider: string) => Promise<string | null>;
    saveBaseUrl: (provider: string, baseUrl: string) => Promise<{ success: boolean }>;
    testConnection: (params: {
      provider: string;
      apiKey?: string;
      modelId?: string;
      baseUrl?: string;
    }) => Promise<{
      success: boolean;
      latencyMs: number;
      message: string;
      modelUsed?: string;
      endpoint?: string;
    }>;
  };
  export: {
    reveal: (path: string) => Promise<void>;
    start: (config: { projectId: string; format: 'epub' | 'txt'; outputPath?: string; author?: string }) => Promise<{ success: boolean; outputPath: string; totalWords: number }>;
    onProgress: (callback: (progress: unknown) => void) => () => void;
  };
  appSettings: {
    get: <T = unknown>(key: string) => Promise<T | null>;
    set: (key: string, value: unknown) => Promise<{ success: boolean }>;
  };
  app: {
    getVersion: () => Promise<string>;
    getLocale: () => Promise<string>;
  };
  dialog: {
    openFile: (options: FileDialogOptions) => Promise<string[] | null>;
    saveFile: (options: FileDialogOptions) => Promise<string | null>;
  };
  plan: {
    setPremise: (projectId: string, premise: string, origin?: 'author' | 'ai') => Promise<Project>;
    chain: (projectId: string, nodeId?: string | null) => Promise<import('../../shared/types/outline').PlanChain>;
    parseText: (raw: string) => Promise<import('../../shared/types/outline').ParsedPlan>;
    applyText: (
      projectId: string,
      plan: import('../../shared/types/outline').ParsedPlan,
      overwritePremise?: boolean
    ) => Promise<import('../../shared/types/outline').ApplyPlanResult>;
  };
  beat: {
    list: (projectId: string, nodeId: string) => Promise<import('../../shared/types/outline').Beat[]>;
    listProject: (projectId: string) => Promise<import('../../shared/types/outline').Beat[]>;
    create: (
      projectId: string,
      nodeId: string,
      data: { text: string; origin?: 'author' | 'ai'; status?: string; targetWords?: number; ord?: number }
    ) => Promise<import('../../shared/types/outline').Beat>;
    update: (
      projectId: string,
      beatId: string,
      data: { text?: string; origin?: 'author' | 'ai'; status?: string; targetWords?: number; ord?: number }
    ) => Promise<import('../../shared/types/outline').Beat>;
    delete: (projectId: string, beatId: string) => Promise<boolean>;
    reorder: (projectId: string, nodeId: string, beatIds: string[]) => Promise<import('../../shared/types/outline').Beat[]>;
  };
  draft: {
    list: (projectId: string, nodeId: string) => Promise<import('../../shared/types/outline').DraftMark[]>;
    register: (
      projectId: string,
      nodeId: string,
      beatId: string | null,
      blockIds: string[]
    ) => Promise<import('../../shared/types/outline').DraftMark[]>;
    setState: (
      projectId: string,
      draftId: string,
      state: 'draft' | 'edited' | 'confirmed'
    ) => Promise<import('../../shared/types/outline').DraftMark>;
    markEdited: (projectId: string, nodeId: string, blockIds: string[]) => Promise<number>;
    confirmAll: (projectId: string, nodeId: string) => Promise<number>;
    delete: (projectId: string, draftId: string) => Promise<boolean>;
  };
  read: {
    latest: (projectId: string, nodeId: string) => Promise<import('../../shared/types/outline').ChapterRead | null>;
    list: (projectId: string, nodeId: string) => Promise<import('../../shared/types/outline').ChapterRead[]>;
    listTouches: (projectId: string, threadId?: string) => Promise<import('../../shared/types/outline').ThreadTouch[]>;
    recordTouch: (
      projectId: string,
      threadId: string,
      nodeId: string,
      kind: 'plant' | 'advance' | 'hint' | 'resolve' | 'drop',
      note: string
    ) => Promise<import('../../shared/types/outline').ThreadTouch>;
    listProposalGroup: (projectId: string, groupId: string) => Promise<unknown[]>;
    acceptProposalGroup: (projectId: string, groupId: string) => Promise<{ success: boolean; count: number }>;
    rejectProposalGroup: (projectId: string, groupId: string) => Promise<{ success: boolean; count: number }>;
  };
  jobs: {
    list: (projectId: string) => Promise<Array<{ id: string; description: string; body: string; overridden: boolean }>>;
    save: (projectId: string, id: string, body: string) => Promise<{ id: string; description: string; body: string; overridden: boolean }>;
    reset: (projectId: string, id: string) => Promise<{ id: string; description: string; body: string; overridden: boolean }>;
  };
}

declare global {
  interface Window {
    api: WindowApi;
  }
}

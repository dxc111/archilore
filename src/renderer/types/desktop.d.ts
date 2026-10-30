import type {
  Workspace,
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
  workspace: {
    list: () => Promise<Workspace[]>;
    create: (data: Partial<Workspace>) => Promise<Workspace>;
    update: (data: Partial<Workspace> & { id: string }) => Promise<Workspace>;
    delete: (id: string) => Promise<{ success: boolean }>;
    getVaultPath: (workspaceId: string) => Promise<string>;
    setVaultPath: (workspaceId: string, customPath?: string) => Promise<string | null>;
    revealVault: (workspaceId: string) => Promise<string>;
    syncVault: (
      workspaceId: string
    ) => Promise<{ success: boolean; path: string; filesCount: number }>;
  };
  project: {
    create: (data: Partial<Project> & { workspaceId?: string }) => Promise<Project>;
    open: (id: string) => Promise<(Project & { axioms: Axiom[] }) | null>;
    list: (workspaceId?: string) => Promise<Project[]>;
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
  };
  character: {
    list: (projectId: string) => Promise<Character[]>;
    create: (data: Partial<Character> & { workspaceId?: string; scope?: string }) => Promise<Character>;
    update: (data: Partial<Character> & { id: string }) => Promise<Character>;
    delete: (id: string) => Promise<{ success: boolean }>;
    search: (query: string) => Promise<Character[]>;
    toggleScope: (id: string) => Promise<Character>;
  };
  location: {
    list: (projectId: string) => Promise<Location[]>;
    create: (data: Partial<Location> & { workspaceId?: string; scope?: string }) => Promise<Location>;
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
    create: (data: Partial<Axiom> & { projectId?: string; workspaceId?: string; scope?: string }) => Promise<Axiom>;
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
  hook: {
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
    generate: (data: {
      projectId: string;
      activeNodeId?: string;
      prompt: string;
      provider?: string;
      modelId?: string;
    }) => Promise<string>;
    audit: (data: {
      projectId: string;
      text: string;
      provider?: string;
      modelId?: string;
    }) => Promise<AuditResult>;
    wizard: (data: {
      prompt?: string;
      provider?: string;
      modelId?: string;
      workspaceId?: string;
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
      scope?: 'universe' | 'project';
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
    cancel: () => Promise<void>;
    onStream: (callback: (chunk: string) => void) => () => void;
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
    sendMessage: (data: {
      sessionId: string;
      projectId: string;
      activeNodeId?: string;
      prompt: string;
      provider?: string;
      modelId?: string;
    }) => Promise<CowriteTurnResult>;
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
      workspaceId?: string;
    }) => Promise<Character>;
    acceptLocationProposal: (data: {
      projectId: string;
      proposal: unknown;
      workspaceId?: string;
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
  sync: {
    configure: (config: unknown) => Promise<unknown>;
    start: () => Promise<unknown>;
    status: () => Promise<unknown>;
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
}

declare global {
  interface Window {
    api: WindowApi;
  }
}

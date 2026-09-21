import type {
  Workspace,
  Project,
  Axiom,
  Character,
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
} from '@shared/types/index.js';
import type { ModelMeta } from '@shared/models.js';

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
      prompt: string;
      provider?: string;
      modelId?: string;
      workspaceId?: string;
    }) => Promise<{ projectId: string; projectName: string; protagonistName: string }>;
    generateBranding: (
      data: GenerateBrandingInput
    ) => Promise<GenerateBrandingOutput>;
    generateChapterTitles: (
      data: GenerateChapterTitlesInput
    ) => Promise<GenerateChapterTitlesOutput>;
    cancel: () => Promise<void>;
    onStream: (callback: (chunk: string) => void) => () => void;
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
    start: (config: unknown) => Promise<unknown>;
    onProgress: (callback: (progress: unknown) => void) => () => void;
  };
  appSettings: {
    get: <T = any>(key: string) => Promise<T | null>;
    set: (key: string, value: unknown) => Promise<{ success: boolean }>;
  };
  app: {
    getVersion: () => Promise<string>;
    getLocale: () => Promise<string>;
  };
  dialog: {
    openFile: (options: unknown) => Promise<unknown>;
    saveFile: (options: unknown) => Promise<unknown>;
  };
}

declare global {
  interface Window {
    api: WindowApi;
  }
}

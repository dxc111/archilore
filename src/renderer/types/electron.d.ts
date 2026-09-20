import type {
  Workspace,
  Project,
  Axiom,
  Character,
  OutlineNode,
  ContentBlock,
  AuditResult,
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
  };
  outline: {
    load: (projectId: string) => Promise<{ roots: OutlineNode[]; projectId: string }>;
    createNode: (data: Partial<OutlineNode>) => Promise<OutlineNode>;
    updateNode: (data: Partial<OutlineNode> & { id: string }) => Promise<OutlineNode>;
    deleteNode: (nodeId: string) => Promise<{ success: boolean }>;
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
  agent: {
    generate: (data: {
      projectId: string;
      activeNodeId?: string;
      prompt: string;
      provider?: string;
      modelId?: string;
    }) => Promise<string>;
    audit: (data: { projectId: string; text: string }) => Promise<AuditResult>;
    wizard: (data: {
      prompt: string;
      provider?: string;
      modelId?: string;
      workspaceId?: string;
    }) => Promise<{ projectId: string; projectName: string; protagonistName: string }>;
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

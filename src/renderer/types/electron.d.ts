import type {
  Project,
  Axiom,
  Character,
  OutlineNode,
  ContentBlock,
  AuditResult,
} from '@shared/types/index.js';

export interface WindowApi {
  project: {
    create: (data: Partial<Project>) => Promise<Project>;
    open: (id: string) => Promise<(Project & { axioms: Axiom[] }) | null>;
    list: () => Promise<Project[]>;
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
    create: (data: Partial<Character>) => Promise<Character>;
    update: (data: Partial<Character> & { id: string }) => Promise<Character>;
    delete: (id: string) => Promise<{ success: boolean }>;
    search: (query: string) => Promise<Character[]>;
  };
  axiom: {
    list: (projectId: string) => Promise<Axiom[]>;
    create: (data: Partial<Axiom> & { projectId: string }) => Promise<Axiom>;
    update: (data: Partial<Axiom> & { id: string }) => Promise<Axiom>;
    delete: (id: string) => Promise<{ success: boolean }>;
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
    }) => Promise<{ projectId: string; projectName: string; protagonistName: string }>;
    cancel: () => Promise<void>;
    onStream: (callback: (chunk: string) => void) => () => void;
  };
  byok: {
    saveKey: (provider: string, key: string) => Promise<{ success: boolean }>;
    getProviders: () => Promise<Array<{ provider: string; hasKey: boolean; enabled: boolean; defaultModel?: string }>>;
    getModels: (provider?: string) => Promise<Array<{
      id: string;
      name: string;
      provider: string;
      contextWindow?: number;
      maxTokens?: number;
      reasoning?: boolean;
      description?: string;
      tag?: string;
      isDefault?: boolean;
    }>>;
    saveDefaultModel: (provider: string, modelId: string) => Promise<{ success: boolean }>;
    getDefaultModel: (provider: string) => Promise<string | null>;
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

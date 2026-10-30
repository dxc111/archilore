/**
 * Tauri adapter for window.api.
 * Author-path commands invoke Rust. Encrypted sync stays refused; it is outside the current acceptance.
 */
import { getVersion } from '@tauri-apps/api/app';
import { TAURI_COMMANDS, DESKTOP_EVENTS } from '@shared/constants';
import type { Axiom } from '@shared/types/index.js';
import type { ModelMeta } from '@shared/models.js';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { WindowApi } from '../types/desktop';
import type {
  ChatMessage,
  ChatSession,
  ContentBlock,
  CowriteStreamEvent,
  CowriteTurnResult,
  OutlineNode,
  Project,
  Workspace,
} from '@shared/types/index.js';

function notReady(feature: string): never {
  throw new Error(`${feature} 尚未迁到 Rust 服务（见 docs/MIGRATION.md）`);
}

const streamListeners = new Set<(event: CowriteStreamEvent) => void>();
let streamUnlisten: Promise<UnlistenFn> | null = null;

function ensureStreamBus(): Promise<UnlistenFn> {
  if (streamUnlisten) return streamUnlisten;
  streamUnlisten = listen<CowriteStreamEvent>(DESKTOP_EVENTS.CHAT_STREAM, (event) => {
    for (const listener of streamListeners) listener(event.payload);
  }).catch((error: unknown) => {
    streamUnlisten = null;
    throw error;
  });
  return streamUnlisten;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function createTauriApi(): WindowApi {
  let legacySession: string | null = null;
  let legacyGenerating = false;
  let legacyCancelled = false;
  const exportListeners = new Set<(progress: unknown) => void>();
  const api: WindowApi = {
    workspace: {
      list: () => invoke<Workspace[]>(TAURI_COMMANDS.WORKSPACE_LIST),
      create: (data: Partial<Workspace>) => invoke<Workspace>(TAURI_COMMANDS.WORKSPACE_CREATE, { data }),
      update: (data: Partial<Workspace> & { id: string }) =>
        invoke<Workspace>(TAURI_COMMANDS.WORKSPACE_UPDATE, { data }),
      delete: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.WORKSPACE_DELETE, { id }),
      getVaultPath: (workspaceId: string) => invoke<string>(TAURI_COMMANDS.VAULT_GET, { workspaceId }),
      setVaultPath: (workspaceId: string, customPath?: string) =>
        invoke<string>(TAURI_COMMANDS.VAULT_SET, { workspaceId, path: customPath }),
      revealVault: (workspaceId: string) => invoke<string>(TAURI_COMMANDS.VAULT_REVEAL, { workspaceId }),
      syncVault: (workspaceId: string) =>
        invoke<{ success: boolean; path: string; filesCount: number }>(TAURI_COMMANDS.VAULT_SYNC, { workspaceId }),
    },
    project: {
      create: (data: Partial<Project> & { workspaceId?: string }) =>
        invoke<Project>(TAURI_COMMANDS.PROJECT_CREATE, { data }),
      open: (id: string) => invoke<(Project & { axioms: Axiom[] }) | null>(TAURI_COMMANDS.PROJECT_OPEN, { id }),
      list: (workspaceId?: string) => invoke<Project[]>(TAURI_COMMANDS.PROJECT_LIST, { workspaceId }),
      save: (data: Partial<Project>) => invoke<Project>(TAURI_COMMANDS.PROJECT_SAVE, { data }),
      delete: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.PROJECT_DELETE, { id }),
      trash: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.PROJECT_TRASH, { id }),
      trashList: () => invoke<Project[]>(TAURI_COMMANDS.PROJECT_TRASH_LIST),
      restore: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.PROJECT_RESTORE, { id }),
      destroy: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.PROJECT_DESTROY, { id }),
      clearTrash: () => invoke<{ success: boolean; count: number }>(TAURI_COMMANDS.PROJECT_CLEAR_TRASH),
      importTxtAnalyze: (filePath: string) => invoke(TAURI_COMMANDS.IMPORT_TXT_ANALYZE, { filePath }),
      importTxtExecute: (options: unknown) => invoke(TAURI_COMMANDS.IMPORT_TXT_EXECUTE, { options }),
    },
    mention: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.MENTION_LIST, { projectId }),
      dismiss: (id: string) => invoke(TAURI_COMMANDS.MENTION_DISMISS, { id }),
      note: (data: { projectId: string; nodeId?: string | null; name: string }) =>
        invoke(TAURI_COMMANDS.MENTION_NOTE, { data }),
    },
    outline: {
      load: (projectId: string) =>
        invoke<{ roots: OutlineNode[]; projectId: string }>(TAURI_COMMANDS.OUTLINE_LOAD, { projectId }),
      createNode: (data: Partial<OutlineNode>) =>
        invoke<OutlineNode>(TAURI_COMMANDS.OUTLINE_CREATE_NODE, { data }),
      updateNode: (data: Partial<OutlineNode> & { id: string }) =>
        invoke<OutlineNode>(TAURI_COMMANDS.OUTLINE_UPDATE_NODE, { data }),
      deleteNode: (nodeId: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.OUTLINE_DELETE_NODE, { nodeId }),
      trashNode: (nodeId: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.OUTLINE_TRASH_NODE, { nodeId }),
      trashList: (projectId?: string) =>
        invoke<(OutlineNode & { projectName?: string; parentTitle?: string })[]>(
          TAURI_COMMANDS.OUTLINE_TRASH_LIST,
          { projectId }
        ),
      restoreNode: (nodeId: string) =>
        invoke<{ success: boolean; restoredCount?: number }>(TAURI_COMMANDS.OUTLINE_RESTORE_NODE, { nodeId }),
      destroyNode: (nodeId: string) =>
        invoke<{ success: boolean; destroyedCount?: number }>(TAURI_COMMANDS.OUTLINE_DESTROY_NODE, { nodeId }),
      clearTrash: (projectId?: string) =>
        invoke<{ success: boolean; count: number }>(TAURI_COMMANDS.OUTLINE_CLEAR_TRASH, { projectId }),
      moveNode: (data) =>
        invoke(TAURI_COMMANDS.OUTLINE_MOVE_NODE, { data }),
    },
    character: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.CHARACTER_LIST, { projectId }),
      create: (data: unknown) => invoke(TAURI_COMMANDS.CHARACTER_CREATE, { data }),
      update: (data: unknown) => invoke(TAURI_COMMANDS.CHARACTER_UPDATE, { data }),
      delete: (id: string) => invoke(TAURI_COMMANDS.CHARACTER_DELETE, { id }),
      search: (query: string) => invoke(TAURI_COMMANDS.CHARACTER_SEARCH, { query }),
      toggleScope: (id: string) => invoke(TAURI_COMMANDS.CHARACTER_TOGGLE_SCOPE, { id }),
    },
    location: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.LOCATION_LIST, { projectId }),
      create: (data: unknown) => invoke(TAURI_COMMANDS.LOCATION_CREATE, { data }),
      update: (data: unknown) => invoke(TAURI_COMMANDS.LOCATION_UPDATE, { data }),
      delete: (id: string) => invoke(TAURI_COMMANDS.LOCATION_DELETE, { id }),
      toggleScope: (id: string) => invoke(TAURI_COMMANDS.LOCATION_TOGGLE_SCOPE, { id }),
    },
    relationship: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.RELATIONSHIP_LIST, { projectId }),
    },
    axiom: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.AXIOM_LIST, { projectId }),
      create: (data: unknown) => invoke(TAURI_COMMANDS.AXIOM_CREATE, { data }),
      update: (data: unknown) => invoke(TAURI_COMMANDS.AXIOM_UPDATE, { data }),
      delete: (id: string) => invoke(TAURI_COMMANDS.AXIOM_DELETE, { id }),
      toggleScope: (id: string) => invoke(TAURI_COMMANDS.AXIOM_TOGGLE_SCOPE, { id }),
    },
    content: {
      loadBlocks: (projectId: string, nodeId: string) =>
        invoke<ContentBlock[]>(TAURI_COMMANDS.CONTENT_LOAD_BLOCKS, { projectId, nodeId }),
      saveBlocks: (projectId: string, nodeId: string, blocks: ContentBlock[]) =>
        invoke<{ success: boolean; totalWordCount: number; hash: string }>(
          TAURI_COMMANDS.CONTENT_SAVE_BLOCKS,
          { projectId, nodeId, blocks }
        ),
    },
    hook: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.HOOK_LIST, { projectId }),
      create: (input: unknown) => invoke(TAURI_COMMANDS.HOOK_CREATE, { input }),
      update: (input: unknown) => invoke(TAURI_COMMANDS.HOOK_UPDATE, { input }),
      delete: (id: string) => invoke(TAURI_COMMANDS.HOOK_DELETE, { id }),
      addBreadcrumb: (id: string, nodeId: string, note: string) =>
        invoke(TAURI_COMMANDS.HOOK_ADD_BREADCRUMB, { id, nodeId, note }),
      resolve: (id: string, resolvedNodeId: string, notes?: string) =>
        invoke(TAURI_COMMANDS.HOOK_RESOLVE, { id, resolvedNodeId, notes }),
    },
    pacing: {
      analyzeProject: (projectId: string) => invoke(TAURI_COMMANDS.PACING_ANALYZE, { projectId }),
      evaluateChapter: (data: {
        chapterId: string;
        chapterTitle: string;
        order: number;
        text: string;
      }) => invoke(TAURI_COMMANDS.PACING_EVALUATE, data),
    },
    deAi: {
      lint: (text: string) => invoke(TAURI_COMMANDS.DEAI_LINT, { text }),
      rewrite: (data) => invoke(TAURI_COMMANDS.DEAI_REWRITE, { data }),
    },
    agent: {
      generate: async (data) => {
        if (legacyGenerating) throw new Error('仍在生成，请先暂停');
        legacyGenerating = true;
        legacyCancelled = false;
        try {
          await ensureStreamBus();
          const session = await api.chat.createSession({ projectId: data.projectId, nodeId: data.activeNodeId, title: data.prompt.slice(0, 16) });
          legacySession = session.id;
          if (legacyCancelled) throw new DOMException('已取消', 'AbortError');
          const result = await api.chat.sendMessage({ ...data, sessionId: session.id });
          if (result.status === 'error') throw new Error(result.turn.error || '生成失败');
          return result.fullOutput;
        } finally {
          legacySession = null;
          legacyGenerating = false;
        }
      },
      audit: (data: { projectId: string; text: string; provider?: string; modelId?: string }) =>
        invoke(TAURI_COMMANDS.AGENT_AUDIT, data),
      wizard: (payload: unknown) => invoke(TAURI_COMMANDS.AGENT_WIZARD, { payload }),
      generateBranding: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_BRANDING, { data }),
      generateChapterTitles: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_CHAPTER_TITLES, { data }),
      generateCharacter: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_CHARACTER, { data }),
      generateLocation: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_LOCATION, { data }),
      generateAxiom: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_AXIOM, { data }),
      extractEntities: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_EXTRACT, { data }),
      generateNames: (payload: unknown) => invoke(TAURI_COMMANDS.AGENT_NAMES, { payload }),
      cancel: async () => {
        legacyCancelled = true;
        if (legacySession) await api.chat.abortMessage(legacySession);
      },
      onStream: (callback: (chunk: string) => void) => api.chat.onStream((event) => {
        if (event.sessionId === legacySession && event.type === 'text') callback(event.delta);
      }),
    },
    chat: {
      listSessions: (projectId: string, nodeId?: string | null) =>
        invoke<ChatSession[]>(TAURI_COMMANDS.CHAT_SESSION_LIST, { projectId, nodeId }),
      createSession: (options: {
        projectId: string;
        nodeId?: string | null;
        title?: string;
        sessionType?: string;
      }) => invoke<ChatSession>(TAURI_COMMANDS.CHAT_SESSION_CREATE, { options }),
      getSession: (sessionId: string) =>
        invoke<ChatSession | null>(TAURI_COMMANDS.CHAT_SESSION_GET, { sessionId }),
      updateSession: (
        sessionId: string,
        data: { title?: string; contextSummary?: string; nodeId?: string | null }
      ) => invoke<ChatSession | null>(TAURI_COMMANDS.CHAT_SESSION_UPDATE, { sessionId, data }),
      deleteSession: (sessionId: string) => invoke<boolean>(TAURI_COMMANDS.CHAT_SESSION_DELETE, { sessionId }),
      getActivePath: (sessionId: string) =>
        invoke<ChatMessage[]>(TAURI_COMMANDS.CHAT_ACTIVE_PATH, { sessionId }),
      getAllMessages: (sessionId: string) =>
        invoke<ChatMessage[]>(TAURI_COMMANDS.CHAT_ALL_MESSAGES, { sessionId }),
      switchBranch: (sessionId: string, messageId: string) =>
        invoke<boolean>(TAURI_COMMANDS.CHAT_SWITCH_BRANCH, { sessionId, messageId }),
      pruneTools: (sessionId: string, keepRecentTurns?: number) =>
        invoke<{ prunedCount: number; tokensSaved: number }>(TAURI_COMMANDS.CHAT_PRUNE_TOOLS, {
          sessionId,
          keepRecentTurns,
        }),
      sendMessage: async (data: {
        sessionId: string;
        projectId: string;
        activeNodeId?: string;
        prompt: string;
        provider?: string;
        modelId?: string;
      }) => {
        await ensureStreamBus();
        return invoke<CowriteTurnResult>(TAURI_COMMANDS.CHAT_STREAM, { data });
      },
      onStream: (callback: (event: CowriteStreamEvent) => void) => {
        streamListeners.add(callback);
        return () => {
          streamListeners.delete(callback);
        };
      },
      abortMessage: (sessionId?: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.CHAT_ABORT, { sessionId }),
      resumeMessage: async (data: {
        sessionId: string;
        messageId: string;
        projectId: string;
        activeNodeId?: string;
        provider?: string;
        modelId?: string;
      }) => {
        await ensureStreamBus();
        return invoke<CowriteTurnResult>(TAURI_COMMANDS.CHAT_RESUME, { data });
      },
      acceptCharacterProposal: (data: {
        projectId: string;
        proposal: unknown;
        workspaceId?: string;
      }) => invoke(TAURI_COMMANDS.CHAT_ACCEPT_CHARACTER, data),
      acceptLocationProposal: (data: {
        projectId: string;
        proposal: unknown;
        workspaceId?: string;
      }) => invoke(TAURI_COMMANDS.CHAT_ACCEPT_LOCATION, data),
      acceptForeshadowing: (data: { projectId: string; proposal: unknown }) =>
        invoke(TAURI_COMMANDS.CHAT_ACCEPT_FORESHADOWING, data),
      acceptOutlineDeletion: (data: { projectId: string; nodeId: string }) =>
        invoke(TAURI_COMMANDS.CHAT_ACCEPT_OUTLINE_DELETION, data),
      metabolizeSession: (sessionId: string) => invoke(TAURI_COMMANDS.CHAT_METABOLIZE, { sessionId }),
    },
    byok: {
      saveKey: (provider: string, key: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.BYOK_SAVE_KEY, { provider, key }),
      getProviders: () =>
        invoke<
          Array<{
            provider: string;
            hasKey: boolean;
            enabled: boolean;
            defaultModel?: string;
            baseUrl?: string;
          }>
        >(TAURI_COMMANDS.BYOK_GET_PROVIDERS),
      getModels: (provider?: string) =>
        provider ? invoke(TAURI_COMMANDS.BYOK_GET_MODELS, { provider }) : Promise.resolve([]),
      fetchRemoteModels: async (provider: string) => {
        const models = await invoke<ModelMeta[]>(TAURI_COMMANDS.BYOK_FETCH_MODELS, { provider });
        return { success: true, models, count: models.length };
      },
      saveDefaultModel: (provider: string, modelId: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.BYOK_SAVE_DEFAULT_MODEL, { provider, modelId }),
      getDefaultModel: (provider: string) =>
        invoke<string | null>(TAURI_COMMANDS.BYOK_GET_DEFAULT_MODEL, { provider }),
      saveBaseUrl: (provider: string, baseUrl: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.BYOK_SAVE_BASE_URL, { provider, baseUrl }),
      testConnection: (params: {
        provider: string;
        apiKey?: string;
        modelId?: string;
        baseUrl?: string;
      }) => invoke(TAURI_COMMANDS.BYOK_TEST_CONNECTION, { params }),
    },
    sync: {
      configure: () => notReady('加密同步'),
      start: () => notReady('加密同步'),
      status: async () => ({ status: 'idle' as const }),
    },
    export: {
      reveal: (path) => invoke<void>(TAURI_COMMANDS.EXPORT_REVEAL, { path }),
      start: async (options) => {
        for (const listener of exportListeners) listener({ status: 'processing', progress: 0 });
        try {
          const result = await invoke<Awaited<ReturnType<WindowApi['export']['start']>>>(TAURI_COMMANDS.EXPORT_START, { options });
          for (const listener of exportListeners) listener({ status: 'completed', progress: 100, ...result });
          return result;
        } catch (error: unknown) {
          for (const listener of exportListeners) listener({ status: 'failed', error: String(error) });
          throw error;
        }
      },
      onProgress: (callback) => {
        exportListeners.add(callback);
        return () => { exportListeners.delete(callback); };
      },
    },
    appSettings: {
      get: <T = unknown>(key: string) => invoke<T | null>(TAURI_COMMANDS.APP_SETTING_GET, { key }),
      set: (key: string, value: unknown) => invoke(TAURI_COMMANDS.APP_SETTING_SET, { key, value }),
    },
    app: {
      getVersion,
      getLocale: async () => (await invoke<string | null>('plugin:os|locale')) ?? navigator.language,
    },
    dialog: {
      openFile: (options: unknown) => invoke(TAURI_COMMANDS.DIALOG_OPEN_FILE, { options }),
      saveFile: (options: unknown) => invoke(TAURI_COMMANDS.DIALOG_SAVE_FILE, { options }),
    },
  };

  return api;
}

export function installTauriApi(): boolean {
  if (!isTauriRuntime()) return false;
  (window as Window & { api: WindowApi }).api = createTauriApi();
  return true;
}

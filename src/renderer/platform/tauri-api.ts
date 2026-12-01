/**
 * Tauri adapter for window.api.
 * Every author-path command invokes a named Rust command.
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
  CowriteSendData,
  LoreEntryInput,
  StateSubjectKind,
  LoreStateInput,
  Proposal,
  BackfillProgress,
  MemoryUpdatedEvent,
  RollingSummary,
  ManuscriptSearchResult,
  ManuscriptReplaceResult,
  SnapshotReason,
  ChapterSnapshotMeta,
  ChapterSnapshotDetail,
  WritingSkillMode,
  OutlineNode,
  Project,
  Series,
} from '@shared/types/index.js';

const streamListeners = new Set<(event: CowriteStreamEvent) => void>();
let streamUnlisten: Promise<UnlistenFn> | null = null;

/** Listen to a desktop event; the returned function stops listening. */
function subscribe<T>(event: string, callback: (payload: T) => void): () => void {
  let stop: UnlistenFn | null = null;
  let stopped = false;
  listen<T>(event, (e) => callback(e.payload))
    .then((unlisten) => {
      if (stopped) unlisten();
      else stop = unlisten;
    })
    // Without the desktop event bus (a plain page) there is nothing to hear.
    .catch(() => undefined);
  return () => {
    stopped = true;
    stop?.();
  };
}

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
  const exportListeners = new Set<(progress: unknown) => void>();
  const api: WindowApi = {
    series: {
      list: () => invoke<Series[]>(TAURI_COMMANDS.SERIES_LIST),
      create: (data: Partial<Series>, projectIds?: string[]) =>
        invoke<Series>(TAURI_COMMANDS.SERIES_CREATE, { data, projectIds }),
      update: (data: Partial<Series> & { id: string }) =>
        invoke<Series>(TAURI_COMMANDS.SERIES_UPDATE, { data }),
      delete: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.SERIES_DELETE, { id }),
    },
    vault: {
      getPath: () => invoke<string>(TAURI_COMMANDS.VAULT_GET),
      setPath: (customPath?: string) =>
        invoke<string | null>(TAURI_COMMANDS.VAULT_SET, { path: customPath }),
      reveal: () => invoke<string>(TAURI_COMMANDS.VAULT_REVEAL),
      sync: () =>
        invoke<{ success: boolean; path: string; filesCount: number }>(TAURI_COMMANDS.VAULT_SYNC),
    },
    project: {
      create: (data: Partial<Project>) => invoke<Project>(TAURI_COMMANDS.PROJECT_CREATE, { data }),
      open: (id: string) => invoke<(Project & { axioms: Axiom[] }) | null>(TAURI_COMMANDS.PROJECT_OPEN, { id }),
      list: () => invoke<Project[]>(TAURI_COMMANDS.PROJECT_LIST),
      setSeries: (projectId: string, seriesId: string | null) =>
        invoke<Project>(TAURI_COMMANDS.PROJECT_SET_SERIES, { projectId, seriesId }),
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
      reorder: (projectId, nodeId, targetParentId, targetIndex) =>
        invoke<{ roots: OutlineNode[]; projectId: string }>(TAURI_COMMANDS.OUTLINE_REORDER, {
          projectId,
          nodeId,
          targetParentId,
          targetIndex,
        }),
    },
    character: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.CHARACTER_LIST, { projectId }),
      create: (data: unknown) => invoke(TAURI_COMMANDS.CHARACTER_CREATE, { data }),
      update: (data: unknown) => invoke(TAURI_COMMANDS.CHARACTER_UPDATE, { data }),
      delete: (id: string) => invoke(TAURI_COMMANDS.CHARACTER_DELETE, { id }),
      search: (projectId: string, query: string) =>
        invoke(TAURI_COMMANDS.CHARACTER_SEARCH, { projectId, query }),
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
    thread: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.THREAD_LIST, { projectId }),
      create: (input: unknown) => invoke(TAURI_COMMANDS.THREAD_CREATE, { input }),
      update: (input: unknown) => invoke(TAURI_COMMANDS.THREAD_UPDATE, { input }),
      delete: (id: string) => invoke(TAURI_COMMANDS.THREAD_DELETE, { id }),
      addBreadcrumb: (id: string, nodeId: string, note: string) =>
        invoke(TAURI_COMMANDS.THREAD_ADD_BREADCRUMB, { id, nodeId, note }),
      resolve: (id: string, resolvedNodeId: string, notes?: string) =>
        invoke(TAURI_COMMANDS.THREAD_RESOLVE, { id, resolvedNodeId, notes }),
    },
    entries: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.ENTRY_LIST, { projectId }),
      create: (data: LoreEntryInput) => invoke(TAURI_COMMANDS.ENTRY_CREATE, { data }),
      update: (data: LoreEntryInput) => invoke(TAURI_COMMANDS.ENTRY_UPDATE, { data }),
      delete: (id: string) => invoke(TAURI_COMMANDS.ENTRY_DELETE, { id }),
    },
    states: {
      list: (projectId: string, subjectKind: StateSubjectKind, subjectId: string) =>
        invoke(TAURI_COMMANDS.STATE_LIST, { projectId, subjectKind, subjectId }),
      add: (projectId: string, data: LoreStateInput) => invoke(TAURI_COMMANDS.STATE_ADD, { projectId, data }),
      delete: (id: string) => invoke(TAURI_COMMANDS.STATE_DELETE, { id }),
      asOf: (projectId: string, subjectKind: StateSubjectKind, asOf?: string | null) =>
        invoke<Record<string, Record<string, string>>>(TAURI_COMMANDS.STATE_AS_OF, {
          projectId,
          subjectKind,
          asOf: asOf ?? null,
        }),
    },
    proposals: {
      list: (projectId: string, status?: Proposal['status']) =>
        invoke(TAURI_COMMANDS.PROPOSAL_LIST, { projectId, status }),
      accept: (id: string, edited?: Record<string, unknown>) =>
        invoke(TAURI_COMMANDS.PROPOSAL_ACCEPT, { id, edited }),
      reject: (id: string) => invoke(TAURI_COMMANDS.PROPOSAL_REJECT, { id }),
    },
    skills: {
      list: (projectId?: string) => invoke(TAURI_COMMANDS.SKILL_LIST, { projectId }),
      import: (path: string) => invoke(TAURI_COMMANDS.SKILL_IMPORT, { path }),
      remove: (name: string) => invoke(TAURI_COMMANDS.SKILL_REMOVE, { name }),
      setMode: (projectId: string, name: string, mode: WritingSkillMode | 'off') =>
        invoke(TAURI_COMMANDS.SKILL_SET_MODE, { projectId, name, mode }),
    },
    memory: {
      listSummaries: (projectId: string) =>
        invoke<RollingSummary[]>(TAURI_COMMANDS.MEMORY_LIST_SUMMARIES, { projectId }),
      saveAuthorSummary: (projectId: string, nodeId: string, summary: string) =>
        invoke<{ success: boolean }>(TAURI_COMMANDS.MEMORY_SAVE_AUTHOR_SUMMARY, {
          projectId,
          nodeId,
          summary,
        }),
      backfillEstimate: (projectId: string) => invoke(TAURI_COMMANDS.MEMORY_BACKFILL_ESTIMATE, { projectId }),
      backfillStart: (projectId: string) => invoke(TAURI_COMMANDS.MEMORY_BACKFILL_START, { projectId }),
      backfillCancel: (projectId: string) => invoke(TAURI_COMMANDS.MEMORY_BACKFILL_CANCEL, { projectId }),
      onBackfill: (callback: (event: BackfillProgress) => void) =>
        subscribe<BackfillProgress>(DESKTOP_EVENTS.MEMORY_BACKFILL, callback),
      onUpdated: (callback: (event: MemoryUpdatedEvent) => void) =>
        subscribe<MemoryUpdatedEvent>(DESKTOP_EVENTS.MEMORY_UPDATED, callback),
    },
    manuscript: {
      search: (projectId: string, query: string, limit?: number) =>
        invoke<ManuscriptSearchResult>(TAURI_COMMANDS.MANUSCRIPT_SEARCH, {
          projectId,
          query,
          limit,
        }),
      replace: (projectId: string, find: string, replace: string, nodeIds: string[]) =>
        invoke<ManuscriptReplaceResult>(TAURI_COMMANDS.MANUSCRIPT_REPLACE, {
          projectId,
          find,
          replace,
          nodeIds,
        }),
    },
    snapshots: {
      list: (projectId: string, nodeId: string) =>
        invoke<ChapterSnapshotMeta[]>(TAURI_COMMANDS.SNAPSHOT_LIST, { projectId, nodeId }),
      create: (projectId: string, nodeId: string, reason?: SnapshotReason, label?: string) =>
        invoke<ChapterSnapshotMeta>(TAURI_COMMANDS.SNAPSHOT_CREATE, {
          projectId,
          nodeId,
          reason,
          label,
        }),
      get: (projectId: string, snapshotId: string) =>
        invoke<ChapterSnapshotDetail>(TAURI_COMMANDS.SNAPSHOT_GET, { projectId, snapshotId }),
      restore: (projectId: string, nodeId: string, snapshotId: string) =>
        invoke<{ success: boolean; totalWordCount: number; restoredSnapshotId: string }>(
          TAURI_COMMANDS.SNAPSHOT_RESTORE,
          { projectId, nodeId, snapshotId }
        ),
      delete: (id: string) => invoke<{ success: boolean }>(TAURI_COMMANDS.SNAPSHOT_DELETE, { id }),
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
      audit: (data: { projectId: string; text: string; nodeId?: string; provider?: string; modelId?: string }) =>
        invoke(TAURI_COMMANDS.AGENT_AUDIT, data),
      wizard: (payload: unknown) => invoke(TAURI_COMMANDS.AGENT_WIZARD, { payload }),
      generateBranding: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_BRANDING, { data }),
      generateChapterTitles: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_CHAPTER_TITLES, { data }),
      generateCharacter: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_CHARACTER, { data }),
      generateLocation: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_LOCATION, { data }),
      generateAxiom: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_AXIOM, { data }),
      extractEntities: (data: unknown) => invoke(TAURI_COMMANDS.AGENT_EXTRACT, { data }),
      generateNames: (payload: unknown) => invoke(TAURI_COMMANDS.AGENT_NAMES, { payload }),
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
      sendMessage: async (data: CowriteSendData) => {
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
      }) => invoke(TAURI_COMMANDS.CHAT_ACCEPT_CHARACTER, data),
      acceptLocationProposal: (data: {
        projectId: string;
        proposal: unknown;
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
    plan: {
      setPremise: (projectId: string, premise: string, origin?: 'author' | 'ai') =>
        invoke(TAURI_COMMANDS.PLAN_SET_PREMISE, { projectId, premise, origin }),
      chain: (projectId: string, nodeId?: string | null) =>
        invoke(TAURI_COMMANDS.PLAN_CHAIN, { projectId, nodeId: nodeId ?? null }),
      parseText: (raw: string) => invoke(TAURI_COMMANDS.PLAN_PARSE_TEXT, { raw }),
      applyText: (projectId: string, plan: unknown, overwritePremise?: boolean) =>
        invoke(TAURI_COMMANDS.PLAN_APPLY_TEXT, { projectId, plan, overwritePremise }),
    },
    beat: {
      list: (projectId: string, nodeId: string) =>
        invoke(TAURI_COMMANDS.BEAT_LIST, { projectId, nodeId }),
      listProject: (projectId: string) =>
        invoke(TAURI_COMMANDS.BEAT_LIST_PROJECT, { projectId }),
      create: (projectId: string, nodeId: string, data: unknown) =>
        invoke(TAURI_COMMANDS.BEAT_CREATE, { projectId, nodeId, data }),
      update: (projectId: string, beatId: string, data: unknown) =>
        invoke(TAURI_COMMANDS.BEAT_UPDATE, { projectId, beatId, data }),
      delete: (projectId: string, beatId: string) =>
        invoke(TAURI_COMMANDS.BEAT_DELETE, { projectId, beatId }),
      reorder: (projectId: string, nodeId: string, beatIds: string[]) =>
        invoke(TAURI_COMMANDS.BEAT_REORDER, { projectId, nodeId, beatIds }),
    },
    draft: {
      list: (projectId: string, nodeId: string) =>
        invoke(TAURI_COMMANDS.DRAFT_LIST, { projectId, nodeId }),
      register: (projectId: string, nodeId: string, beatId: string | null, blockIds: string[]) =>
        invoke(TAURI_COMMANDS.DRAFT_REGISTER, { projectId, nodeId, beatId, blockIds }),
      setState: (projectId: string, draftId: string, state: 'draft' | 'edited' | 'confirmed') =>
        invoke(TAURI_COMMANDS.DRAFT_SET_STATE, { projectId, draftId, state }),
      markEdited: (projectId: string, nodeId: string, blockIds: string[]) =>
        invoke(TAURI_COMMANDS.DRAFT_MARK_EDITED, { projectId, nodeId, blockIds }),
      confirmAll: (projectId: string, nodeId: string) =>
        invoke(TAURI_COMMANDS.DRAFT_CONFIRM_ALL, { projectId, nodeId }),
      delete: (projectId: string, draftId: string) =>
        invoke(TAURI_COMMANDS.DRAFT_DELETE, { projectId, draftId }),
    },
    read: {
      latest: (projectId: string, nodeId: string) =>
        invoke(TAURI_COMMANDS.CHAPTER_READ_LATEST, { projectId, nodeId }),
      list: (projectId: string, nodeId: string) =>
        invoke(TAURI_COMMANDS.CHAPTER_READ_LIST, { projectId, nodeId }),
      listTouches: (projectId: string, threadId?: string) =>
        invoke(TAURI_COMMANDS.THREAD_TOUCH_LIST, { projectId, threadId: threadId ?? null }),
      recordTouch: (
        projectId: string,
        threadId: string,
        nodeId: string,
        kind: 'plant' | 'advance' | 'hint' | 'resolve' | 'drop',
        note: string
      ) => invoke(TAURI_COMMANDS.THREAD_TOUCH_RECORD, { projectId, threadId, nodeId, kind, note }),
      listProposalGroup: (projectId: string, groupId: string) =>
        invoke(TAURI_COMMANDS.PROPOSAL_GROUP_LIST, { projectId, groupId }),
      acceptProposalGroup: (projectId: string, groupId: string) =>
        invoke(TAURI_COMMANDS.PROPOSAL_GROUP_ACCEPT, { projectId, groupId }),
      rejectProposalGroup: (projectId: string, groupId: string) =>
        invoke(TAURI_COMMANDS.PROPOSAL_GROUP_REJECT, { projectId, groupId }),
    },
    jobs: {
      list: (projectId: string) => invoke(TAURI_COMMANDS.JOB_PROMPT_LIST, { projectId }),
      save: (projectId: string, id: string, body: string) =>
        invoke(TAURI_COMMANDS.JOB_PROMPT_SAVE, { projectId, id, body }),
      reset: (projectId: string, id: string) =>
        invoke(TAURI_COMMANDS.JOB_PROMPT_RESET, { projectId, id }),
    },
  };

  return api;
}

export function installTauriApi(): boolean {
  if (!isTauriRuntime()) return false;
  (window as Window & { api: WindowApi }).api = createTauriApi();
  return true;
}

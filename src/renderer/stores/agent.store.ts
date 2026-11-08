// ============================================================================
// Archilore — Zustand Store: 伴写、持久会话与大纲同步
// ============================================================================

import { create } from 'zustand';
import { getDefaultModelForProvider } from '@shared/models';
import { storedRequestContext } from '@shared/cowrite-anchor';
import type { AuditViolation, ChatMessage, ChatSession, CowriteMode, CowriteStreamEvent, CowriteMessageMetadata, CowriteRequestContext } from '@shared/types/index.js';
import { useEditorStore } from './editor.store';
import { useOutlineStore } from './outline.store';
import { useProjectStore } from './project.store';
import { showToast } from './toast.store';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  metadata?: CowriteMessageMetadata;
  error?: string;
}

/** 推演分叉：同一处另起的几条，这一条是第几条。 */
export interface BranchInfo {
  index: number;
  total: number;
  siblings: string[];
}

/** 每条消息在推演树里的位置：同一父消息、同一角色的兄弟消息。 */
export function branchMap(all: ChatMessage[], path: ChatMessage[]): Record<string, BranchInfo> {
  const out: Record<string, BranchInfo> = {};
  for (const message of path) {
    const siblings = all
      .filter((m) => m.parentId === message.parentId && m.role === message.role && m.role === 'user')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((m) => m.id);
    if (siblings.length > 1) out[message.id] = { index: siblings.indexOf(message.id), total: siblings.length, siblings };
  }
  return out;
}

/** 某条消息下最新的末端：一路取最晚的子消息。 */
export function newestLeaf(all: ChatMessage[], startId: string): string {
  let current = startId;
  for (let guard = 0; guard < 10000; guard += 1) {
    const children = all.filter((m) => m.parentId === current).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (children.length === 0) return current;
    current = children[0].id;
  }
  return current;
}

interface AgentState {
  isGenerating: boolean;
  /** 面板里作者选的任务；编辑器入口另行指定续写或改写 */
  cowriteMode: CowriteMode;
  setCowriteMode: (mode: CowriteMode) => void;
  branches: Record<string, BranchInfo>;
  /** 切到另一条推演 */
  switchToBranch: (messageId: string) => Promise<void>;
  /** 从这条作者消息处另起一条推演，正文不变 */
  forkFrom: (userMessageId: string, prompt: string) => Promise<boolean>;
  isAuditing: boolean;
  auditError: string | null;
  /** 最近一次核对完成的章节；用来区分“核对过、没有冲突”和“还没核对” */
  auditedNodeId: string | null;
  streamText: string;
  violations: AuditViolation[];
  dismissedProposalKeys: string[];
  messages: AgentChatMessage[];
  activeProvider: string;
  activeModelId: string;

  // 会话持久化与历史治理
  sessions: ChatSession[];
  currentSessionId: string | null;
  isLoadingSessions: boolean;
  isHistoryOpen: boolean;

  setIsHistoryOpen: (open: boolean) => void;
  setActiveModel: (provider: string, modelId: string) => void;
  setActiveProvider: (provider: string) => Promise<void>;

  loadSessions: (projectId: string, nodeId?: string | null) => Promise<ChatSession[]>;
  selectSession: (sessionId: string) => Promise<void>;
  createSession: (
    projectId: string,
    nodeId?: string | null,
    title?: string
  ) => Promise<ChatSession>;
  deleteSession: (sessionId: string, projectId: string) => Promise<void>;
  renameSession: (sessionId: string, title: string) => Promise<void>;

  generateCowrite: (
    projectId: string,
    activeNodeId: string,
    prompt: string,
    onChunk?: (chunk: string) => void,
    overrideProvider?: string,
    overrideModelId?: string,
    requestContext?: CowriteRequestContext
  ) => Promise<boolean>;

  auditContent: (projectId: string, text: string) => Promise<AuditViolation[]>;
  dismissViolation: (index: number) => void;
  dismissProposal: (key: string) => void;
  abortCowrite: () => Promise<void>;
  resumeCowrite: (targetMessageId?: string) => Promise<void>;
  clearStream: () => void;
  clearViolations: () => void;
  addMessage: (msg: Omit<AgentChatMessage, 'id' | 'timestamp'>) => void;
}

const DISMISSED_PROPOSAL_KEY = 'archilore_dismissed_proposals';

function readDismissedProposals(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_PROPOSAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

/** Rust 返回的 metadata 已是对象。 */
function parseMessageMetadata(metadata: unknown): CowriteMessageMetadata | undefined {
  return metadata && typeof metadata === 'object' ? (metadata as CowriteMessageMetadata) : undefined;
}

function isHiddenTranscript(role: string, metadata: unknown): boolean {
  if (role === 'tool') return true;
  const parsed = parseMessageMetadata(metadata);
  return parsed?.kind === 'tool_turn' || parsed?.kind === 'tool_result';
}

function withStreamEvent(
  message: AgentChatMessage,
  event: CowriteStreamEvent,
  content: string
): AgentChatMessage {
  const metadata = { ...(message.metadata || {}) };
  if (event.type === 'reset') {
    return {
      ...message,
      content,
      metadata: {
        ...metadata,
        proposals: [],
        locationProposals: [],
        foreshadowingProposals: [],
        outlineDeletions: [],
        toolLabel: undefined,
        retriedAfterContextExceeded: true,
      },
    };
  }
  if (event.type === 'text') return { ...message, content, metadata };
  if (event.type === 'tool') {
    return {
      ...message,
      metadata: { ...metadata, toolLabel: event.phase === 'start' ? event.label : undefined },
    };
  }
  if (event.type === 'proposal') {
    if (event.kind === 'character') {
      return {
        ...message,
        metadata: { ...metadata, proposals: [...(Array.isArray(metadata.proposals) ? metadata.proposals : []), event.payload], toolLabel: undefined },
      };
    }
    if (event.kind === 'location') {
      return {
        ...message,
        metadata: {
          ...metadata,
          locationProposals: [...(Array.isArray(metadata.locationProposals) ? metadata.locationProposals : []), event.payload],
          toolLabel: undefined,
        },
      };
    }
    if (event.kind === 'foreshadowing') {
      return {
        ...message,
        metadata: {
          ...metadata,
          foreshadowingProposals: [...(Array.isArray(metadata.foreshadowingProposals) ? metadata.foreshadowingProposals : []), event.payload],
          toolLabel: undefined,
        },
      };
    }
    return {
      ...message,
      metadata: {
        ...metadata,
        outlineDeletions: [...(Array.isArray(metadata.outlineDeletions) ? metadata.outlineDeletions : []), event.payload],
        toolLabel: undefined,
      },
    };
  }
  return message;
}

const DEFAULT_WELCOME_MESSAGE: AgentChatMessage = {
  id: 'init',
  role: 'assistant',
  content: '草稿会留在这里。点插入正文，才会进入这一章。',
  timestamp: Date.now(),
};

function summarizeSession(sessionId: string | null): void {
  if (!sessionId) return;
  void window.api.chat.metabolizeSession(sessionId).catch((error: unknown) => {
    showToast('前情提要暂未保存：' + String(error), 'error');
  });
}

export const useAgentStore = create<AgentState>((set, get) => ({
  isGenerating: false,
  isAuditing: false,
  auditError: null,
  auditedNodeId: null,
  streamText: '',
  violations: [],
  dismissedProposalKeys: readDismissedProposals(),
  cowriteMode: 'chat',
  setCowriteMode: (mode) => set({ cowriteMode: mode }),
  branches: {},
  switchToBranch: async (messageId: string) => {
    const sessionId = get().currentSessionId;
    if (!sessionId || get().isGenerating) return;
    try {
      const all = await window.api.chat.getAllMessages(sessionId);
      await window.api.chat.switchBranch(sessionId, newestLeaf(all, messageId));
      await get().selectSession(sessionId);
    } catch (err) {
      console.error('Failed to switch branch:', err);
      showToast('没能切换推演，请重试', 'error');
    }
  },
  forkFrom: async (userMessageId: string, prompt: string) => {
    const sessionId = get().currentSessionId;
    const projectId = useProjectStore.getState().currentProject?.id;
    if (!sessionId || !projectId || get().isGenerating) return false;
    // 同一处重发时按原来的材料（选段、光标、模式）再写一版
    let asked: CowriteRequestContext | undefined;
    try {
      const all = await window.api.chat.getAllMessages(sessionId);
      const original = all.find((m) => m.id === userMessageId);
      asked = storedRequestContext(original?.metadata);
      const parent = original?.parentId;
      if (parent) {
        await window.api.chat.switchBranch(sessionId, parent);
        await get().selectSession(sessionId);
      }
    } catch (err) {
      console.error('Failed to fork:', err);
    }
    const nodeId = asked?.cursor?.nodeId || useOutlineStore.getState().activeNode?.id || '';
    return get().generateCowrite(projectId, nodeId, prompt, undefined, undefined, undefined, asked);
  },
  activeProvider: 'zai-coding-cn',
  activeModelId: 'glm-5.3-flash',

  sessions: [],
  currentSessionId: null,
  isLoadingSessions: false,
  isHistoryOpen: false,

  messages: [DEFAULT_WELCOME_MESSAGE],

  setIsHistoryOpen: (open: boolean) => set({ isHistoryOpen: open }),

  setActiveModel: (provider: string, modelId: string) => {
    set({ activeProvider: provider, activeModelId: modelId });
  },

  setActiveProvider: async (provider: string) => {
    set({ activeProvider: provider, activeModelId: '' });
    try {
      const saved = await window.api.byok.getDefaultModel(provider);
      if (get().activeProvider === provider && !get().activeModelId) {
        set({ activeModelId: saved ?? getDefaultModelForProvider(provider) });
      }
    } catch (error: unknown) {
      showToast('读取模型设置失败：' + String(error), 'error');
    }
  },

  loadSessions: async (projectId: string, nodeId?: string | null) => {
    if (!projectId) return [];
    set({ isLoadingSessions: true });
    try {
      const list = await window.api.chat.listSessions(projectId, nodeId);
      set({ sessions: list });

      // 如果当前没有选中的会话且列表有会话，默认加载最新一条会话
      const current = get().currentSessionId;
      if (!current && list.length > 0) {
        await get().selectSession(list[0].id);
      } else if (current && !list.some((s) => s.id === current)) {
        // 当前选中的会话已被删除或不属于本项目
        if (list.length > 0) {
          await get().selectSession(list[0].id);
        } else {
          set({ currentSessionId: null, messages: [DEFAULT_WELCOME_MESSAGE] });
        }
      }
      return list;
    } catch (err) {
      console.error('Failed to load chat sessions:', err);
      return [];
    } finally {
      set({ isLoadingSessions: false });
    }
  },

  selectSession: async (sessionId: string) => {
    const previous = get().currentSessionId;
    if (previous !== sessionId && !get().isGenerating) summarizeSession(previous);
    try {
      const dbMessages = await window.api.chat.getActivePath(sessionId);
      // Branch info is a convenience: a failure here must not block opening the session.
      let allMessages = dbMessages || [];
      try {
        allMessages = (await window.api.chat.getAllMessages(sessionId)) || allMessages;
      } catch {
        // keep the active path only
      }
      set({ branches: branchMap(allMessages, dbMessages || []) });
      const visibleMessages = (dbMessages || []).filter((message) => !isHiddenTranscript(message.role, message.metadata));
      if (visibleMessages.length > 0) {
        const mappedMessages: AgentChatMessage[] = visibleMessages.map((m) => ({
          id: m.id,
          role: m.role as 'user' | 'assistant' | 'system',
          content: m.content,
          timestamp: m.createdAt ? new Date(m.createdAt).getTime() : Date.now(),
          metadata: parseMessageMetadata(m.metadata),
        }));
        const lastTurn = [...mappedMessages].reverse().find((message) => message.metadata?.turn)?.metadata?.turn;
        set({
          currentSessionId: sessionId, messages: mappedMessages, isHistoryOpen: false,
          ...(lastTurn?.provider && lastTurn.modelId ? { activeProvider: lastTurn.provider, activeModelId: lastTurn.modelId } : {}),
        });
      } else {
        set({
          currentSessionId: sessionId,
          messages: [
            {
              id: `welcome_${sessionId}`,
              role: 'assistant',
              content: '新灵感会话已建立。你可以在此向助手咨询全书大纲、情节转折或正文推演。',
              timestamp: Date.now(),
            },
          ],
          isHistoryOpen: false,
        });
      }
    } catch (err) {
      console.error('Failed to select chat session:', err);
    }
  },

  createSession: async (
    projectId: string,
    nodeId?: string | null,
    title?: string
  ): Promise<ChatSession> => {
    if (!get().isGenerating) summarizeSession(get().currentSessionId);
    const session = await window.api.chat.createSession({
      projectId,
      nodeId: nodeId || null,
      title: title || '新灵感会话',
      sessionType: 'cowrite',
    });

    set((state) => ({
      sessions: [session, ...state.sessions.filter((s) => s.id !== session.id)],
      currentSessionId: session.id,
      messages: [
        {
          id: `welcome_${session.id}`,
          role: 'assistant',
          content: '新灵感会话已建立。你可以随时与我交流大纲设计、新增分卷章节或续写故事。',
          timestamp: Date.now(),
        },
      ],
      isHistoryOpen: false,
    }));

    return session;
  },

  deleteSession: async (sessionId: string, projectId: string) => {
    try {
      await window.api.chat.deleteSession(sessionId);
      await get().loadSessions(projectId);
    } catch (err) {
      console.error('Failed to delete chat session:', err);
    }
  },

  renameSession: async (sessionId: string, title: string) => {
    try {
      await window.api.chat.updateSession(sessionId, { title });
      set((state) => ({
        sessions: state.sessions.map((s) =>
          s.id === sessionId ? { ...s, title, updatedAt: new Date().toISOString() } : s
        ),
      }));
    } catch (err) {
      console.error('Failed to rename chat session:', err);
    }
  },

  generateCowrite: async (
    projectId: string,
    activeNodeId: string,
    prompt: string,
    onChunk?: (chunk: string) => void,
    overrideProvider?: string,
    overrideModelId?: string,
    requestContext?: CowriteRequestContext
  ) => {
    if (get().isGenerating || !prompt.trim()) return false;
    const provider = overrideProvider || get().activeProvider;
    const modelId = overrideModelId || get().activeModelId;
    if (!modelId) { showToast('请先选择模型', 'error'); return false; }
    set({ isGenerating: true, streamText: '' });

    // 伴写总在一本书的持久化会话里进行
    if (!projectId) {
      set({ isGenerating: false });
      showToast('先打开一本书，再开始伴写', 'info');
      return false;
    }
    let sessionId = get().currentSessionId;
    if (!sessionId) {
      const initialTitle = prompt.trim().slice(0, 16) || '灵感对话';
      try {
        const created = await get().createSession(projectId, activeNodeId || null, initialTitle);
        sessionId = created.id;
      } catch (error: unknown) {
        set({ isGenerating: false });
        console.error('Failed to create cowrite session:', error);
        showToast('未能开始对话，输入已保留，请重试', 'error');
        return false;
      }
    }

    // 临时在 UI 中插入用户消息
    const userMsgId = `usr_${Date.now()}`;
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: userMsgId,
          role: 'user',
          content: prompt,
          timestamp: Date.now(),
        },
      ],
    }));

    // 订阅流式事件
    let currentAssistantText = '';
    const assistantMsgId = `asst_${Date.now()}`;

    // 预置占位 Assistant 消息
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          timestamp: Date.now(),
        },
      ],
    }));

    const unsubscribe = window.api.chat.onStream((event) => {
      if (sessionId && event.sessionId && event.sessionId !== sessionId) return;
      if (event.type === 'text') {
        currentAssistantText += event.delta;
        if (onChunk) onChunk(event.delta);
      } else if (event.type === 'reset') {
        currentAssistantText = '';
      }
      const content = currentAssistantText;
      set((state) => ({
        streamText: content,
        messages: state.messages.map((m) =>
          m.id === assistantMsgId ? withStreamEvent(m, event, content) : m
        ),
      }));
    });

    try {
      // 先把稿纸存盘，后端从已保存正文里读取光标前后的文字。
      const editor = useEditorStore.getState();
      if (editor.flushEditor) await editor.flushEditor().catch(() => false);
      const base = requestContext ?? (activeNodeId ? editor.cursorContext?.(false) : null) ?? {};
      const panelMode = get().cowriteMode;
      const material = { ...base, mode: base.mode ?? (panelMode === 'chat' ? undefined : panelMode) };
      const result = await window.api.chat.sendMessage({
        ...material,
        sessionId,
        projectId,
        activeNodeId: activeNodeId || undefined,
        prompt,
        provider,
        modelId,
      });

      const fullText = result?.fullOutput || currentAssistantText;
      const assistantMeta = parseMessageMetadata(result?.assistantMessage?.metadata);
      const settledId = result?.assistantMessage?.id || assistantMsgId;

      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantMsgId
            ? { ...m, id: settledId, content: fullText, metadata: assistantMeta ?? m.metadata, error: result.status === 'error' ? result.turn.error || '这次生成未完成' : undefined }
            : m.id === userMsgId && result.userMessage
              ? { ...m, id: result.userMessage.id }
              : m
        ),
      }));

      if (result.status === 'error') {
        showToast('这次生成未完成，输入与已有草稿已保留', 'error');
      }

      // 若会话是默认名称且这是第一条提问，自动根据用户问题重命名会话
      const currentSession = get().sessions.find((s) => s.id === sessionId);
      if (currentSession && (currentSession.title === '新灵感会话' || !currentSession.title)) {
        const autoTitle = prompt.trim().slice(0, 18);
        if (autoTitle) {
          get().renameSession(sessionId, autoTitle);
        }
      }

      // 大纲联动刷新：如果 Agent 内部调用了大纲工具创建/更新了大纲，立即通知大纲 Store 重载
      if (projectId) {
        useOutlineStore.getState().loadOutline(projectId);
      }

      return result.status === 'completed';
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        console.log('[generateCowrite] Aborted by user');
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: currentAssistantText,
                  metadata: { ...(m.metadata || {}), isPaused: true },
                }
              : m
          ),
        }));
        return false;
      }
      console.error('Agent cowrite error:', err);
      const errMsg = err instanceof Error ? err.message : String(err);
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantMsgId ? { ...m, content: currentAssistantText, error: errMsg } : m
        ),
      }));
      showToast('这次生成未完成，输入与已有草稿已保留', 'error');
      return false;
    } finally {
      unsubscribe();
      set({ isGenerating: false });
      // 刷新会话列表更新时间
      if (projectId) {
        window.api.chat.listSessions(projectId).then((list) => {
          set({ sessions: list });
        });
      }
    }
  },

  abortCowrite: async () => {
    try {
      const sessionId = get().currentSessionId;
      const result = await window.api.chat.abortMessage(sessionId || undefined);
      if (!result?.success) {
        showToast('当前没有正在进行的推演', 'info');
        return;
      }
      set((state) => {
        const msgs = [...state.messages];
        const last = msgs[msgs.length - 1];
        if (last && last.role === 'assistant') {
          msgs[msgs.length - 1] = {
            ...last,
            metadata: { ...(last.metadata || {}), isPaused: true },
          };
        }
        return { messages: msgs };
      });
      showToast('正在停下这轮推演', 'info');
    } catch (err) {
      console.error('Failed to abort cowrite:', err);
    }
  },

  resumeCowrite: async (targetMessageId?: string) => {
    const state = get();
    if (state.isGenerating) return;
    if (!state.activeModelId) { showToast('请先选择模型', 'error'); return; }

    // 1. 寻找目标被暂停的消息 (优先根据传入 ID，或默认最新一条助手消息)
    const msgs = state.messages;
    const targetIdx = targetMessageId
      ? msgs.findIndex((m) => m.id === targetMessageId)
      : msgs.length - 1;

    if (targetIdx < 0) return;
    const targetMsg = msgs[targetIdx];
    if (targetMsg.role !== 'assistant') return;

    // 2. 清理暂停占位标记文本
    const baseText = targetMsg.content.trim();

    set({ isGenerating: true, streamText: baseText });

    // 立即更新该消息去除暂停标记，并重置 isPaused
    set((s) => ({
      messages: s.messages.map((m, idx) =>
        idx === targetIdx
          ? {
              ...m,
              content: baseText,
              metadata: { ...(m.metadata || {}), isPaused: false },
            }
          : m
      ),
    }));

    const sessionId = state.currentSessionId;
    const currentProject = useProjectStore.getState().currentProject;
    const activeNode = useOutlineStore.getState().activeNode;
    const provider = state.activeProvider;
    const modelId = state.activeModelId;

    if (!sessionId || !currentProject) {
      showToast('缺少当前会话或作品上下文', 'error');
      set({ isGenerating: false });
      return;
    }

    let currentContinuedText = '';

    const unsubscribe = window.api.chat.onStream((event) => {
      if (sessionId && event.sessionId && event.sessionId !== sessionId) return;
      if (event.type === 'text') currentContinuedText += event.delta;
      if (event.type === 'reset') currentContinuedText = '';
      const endsWithTerminal = /[。？！…\n”」』]$/.test(baseText);
      const startsWithNewline = /^\s*[\r\n]/.test(currentContinuedText);
      const glue = currentContinuedText && endsWithTerminal && !startsWithNewline ? '\n\n' : '';
      const combined = baseText + glue + currentContinuedText;
      set((s) => ({
        streamText: combined,
        messages: s.messages.map((m, idx) =>
          idx === targetIdx ? withStreamEvent(m, event, combined) : m
        ),
      }));
    });

    try {
      showToast('正在从断点处接着写...', 'info');
      const result = await window.api.chat.resumeMessage({
        sessionId,
        messageId: targetMsg.id,
        projectId: currentProject.id,
        activeNodeId: activeNode?.id || undefined,
        provider,
        modelId,
      });

      const totalContent = result?.fullOutput || baseText + currentContinuedText;
      const assistantMeta = parseMessageMetadata(result?.assistantMessage?.metadata);
      set((s) => ({
        messages: s.messages.map((m, idx) =>
          idx === targetIdx
            ? {
                ...m,
                content: totalContent,
                metadata: assistantMeta ?? { ...(m.metadata || {}), isPaused: result?.status === 'paused' },
              }
            : m
        ),
      }));
      if (result?.status === 'paused') {
        showToast('已再次停下', 'info');
      } else if (result?.status === 'error') {
        showToast(result.turn?.error || '续写没有完成', 'error');
      } else {
        showToast('已从断点接着写完', 'success');
      }
    } catch (err: unknown) {
      const errObj = err as { name?: string; message?: string };
      if (err instanceof Error && err.name === 'AbortError') {
        console.log('[resumeCowrite] Aborted again by user');
        const endsWithTerminal = /[。？！…\n”」』]$/.test(baseText);
        const startsWithNewline = /^\s*[\r\n]/.test(currentContinuedText);
        const glue = currentContinuedText && endsWithTerminal && !startsWithNewline ? '\n\n' : '';
        const combined = baseText + glue + currentContinuedText;
        set((s) => ({
          messages: s.messages.map((m, idx) =>
            idx === targetIdx
              ? {
                  ...m,
                  content: combined,
                  metadata: { ...(m.metadata || {}), isPaused: true },
                }
              : m
          ),
        }));
      } else {
        console.error('Resume cowrite failed:', err);
        showToast(`恢复续写异常: ${errObj?.message || String(err)}`, 'error');
      }
    } finally {
      unsubscribe();
      set({ isGenerating: false });
    }
  },

  auditContent: async (projectId: string, text: string) => {
    set({ isAuditing: true, auditError: null });
    try {
      const nodeId = useOutlineStore.getState().activeNode?.id;
      const result = await window.api.agent.audit({ projectId, text, nodeId });
      set({ violations: result?.violations || [], auditError: null, auditedNodeId: nodeId ?? null });
      return result?.violations || [];
    } catch (err) {
      console.error('Audit failed:', err);
      set({ auditError: '模型这次没有看完' });
      return [];
    } finally {
      set({ isAuditing: false });
    }
  },

  dismissViolation: (index: number) => {
    set((state) => ({
      violations: state.violations.filter((_, itemIndex) => itemIndex !== index),
    }));
  },

  dismissProposal: (key: string) => {
    const next = Array.from(new Set([...get().dismissedProposalKeys, key]));
    try {
      localStorage.setItem(DISMISSED_PROPOSAL_KEY, JSON.stringify(next));
    } catch {
      // 记住丢弃失败时，这一次会话里仍然不再显示
    }
    set({ dismissedProposalKeys: next });
  },

  clearStream: () => set({ streamText: '' }),
  clearViolations: () => set({ violations: [] }),
  addMessage: (msg) =>
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ...msg,
          timestamp: Date.now(),
        },
      ],
    })),
}));

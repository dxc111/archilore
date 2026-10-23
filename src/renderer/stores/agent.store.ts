// ============================================================================
// Archilore — Zustand Store: Pi Agent Assistant, Persistent Chat & Outline Sync
// ============================================================================

import { create } from 'zustand';
import type { AuditViolation, ChatSession } from '@shared/types/index.js';
import { useOutlineStore } from './outline.store';
import { useProjectStore } from './project.store';
import { showToast } from './toast.store';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

interface AgentState {
  isGenerating: boolean;
  isAuditing: boolean;
  streamText: string;
  violations: AuditViolation[];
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
    overrideModelId?: string
  ) => Promise<string>;

  auditContent: (projectId: string, text: string) => Promise<AuditViolation[]>;
  abortCowrite: () => Promise<void>;
  resumeCowrite: (targetMessageId?: string) => Promise<void>;
  clearStream: () => void;
  clearViolations: () => void;
  addMessage: (msg: Omit<AgentChatMessage, 'id' | 'timestamp'>) => void;
}

const DEFAULT_WELCOME_MESSAGE: AgentChatMessage = {
  id: 'init',
  role: 'assistant',
  content:
    '我是 Pi Agent 筑界助手。我可以为你梳理与修改大纲、批量规划章节、设定审计，或者伴写推演精彩正文。直接向我下达指令即可。',
  timestamp: Date.now(),
};

export const useAgentStore = create<AgentState>((set, get) => ({
  isGenerating: false,
  isAuditing: false,
  streamText: '',
  violations: [],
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
    try {
      const dbMessages = await window.api.chat.getActivePath(sessionId);
      if (dbMessages && dbMessages.length > 0) {
        const mappedMessages: AgentChatMessage[] = dbMessages.map((m) => {
          let parsedMeta: Record<string, any> | undefined;
          if (m.metadata) {
            if (typeof m.metadata === 'string') {
              try {
                parsedMeta = JSON.parse(m.metadata);
              } catch {
                parsedMeta = undefined;
              }
            } else if (typeof m.metadata === 'object') {
              parsedMeta = m.metadata;
            }
          }
          return {
            id: m.id,
            role: m.role as 'user' | 'assistant' | 'system',
            content: m.content,
            timestamp: m.createdAt ? new Date(m.createdAt).getTime() : Date.now(),
            metadata: parsedMeta,
          };
        });
        set({ currentSessionId: sessionId, messages: mappedMessages, isHistoryOpen: false });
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
    overrideModelId?: string
  ) => {
    set({ isGenerating: true, streamText: '' });

    const provider = overrideProvider || get().activeProvider || 'zai-coding-cn';
    const modelId = overrideModelId || get().activeModelId || 'glm-5.3-flash';

    // 确保有活跃的持久化会话
    let sessionId = get().currentSessionId;
    if (!sessionId && projectId) {
      const initialTitle = prompt.trim().slice(0, 16) || '灵感对话';
      const created = await get().createSession(projectId, activeNodeId || null, initialTitle);
      sessionId = created.id;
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

    const unsubscribe = window.api.chat.onStream(({ sessionId: streamSid, chunk }) => {
      if (sessionId && streamSid && streamSid !== sessionId) return;
      currentAssistantText += chunk;
      set((state) => ({
        streamText: currentAssistantText,
        messages: state.messages.map((m) =>
          m.id === assistantMsgId ? { ...m, content: currentAssistantText } : m
        ),
      }));
      if (onChunk) onChunk(chunk);
    });

    try {
      if (sessionId) {
        const result = await window.api.chat.sendMessage({
          sessionId,
          projectId,
          activeNodeId: activeNodeId || undefined,
          prompt,
          provider,
          modelId,
        });

        const fullText = result?.fullOutput || currentAssistantText;

        let assistantMeta: Record<string, any> | undefined;
        if (result?.assistantMessage?.metadata) {
          if (typeof result.assistantMessage.metadata === 'string') {
            try {
              assistantMeta = JSON.parse(result.assistantMessage.metadata);
            } catch {
              assistantMeta = undefined;
            }
          } else if (typeof result.assistantMessage.metadata === 'object') {
            assistantMeta = result.assistantMessage.metadata;
          }
        }

        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: fullText, metadata: assistantMeta }
              : m
          ),
        }));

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

        return fullText;
      } else {
        // Fallback: 离线或无 ProjectId 时的单次生成
        const fullText = await window.api.agent.generate({
          projectId,
          activeNodeId: activeNodeId || undefined,
          prompt,
          provider,
          modelId,
        });
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: fullText } : m
          ),
        }));
        return fullText;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || String(err).includes('aborted') || String(err).includes('AbortError')) {
        console.log('[generateCowrite] Aborted by user');
        set((state) => ({
          messages: state.messages.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: currentAssistantText ? `${currentAssistantText}\n\n（创作者已暂停推演）` : '（推演已由创作者暂停）',
                  metadata: { ...(m.metadata || {}), isPaused: true },
                }
              : m
          ),
        }));
        return currentAssistantText;
      }
      console.error('Agent cowrite error:', err);
      const errMsg = `[生成异常] ${err instanceof Error ? err.message : String(err)}`;
      set((state) => ({
        messages: state.messages.map((m) =>
          m.id === assistantMsgId ? { ...m, content: errMsg } : m
        ),
      }));
      return '';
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
      await window.api.chat.abortMessage(sessionId || undefined);
      set({ isGenerating: false });
      set((state) => {
        const msgs = [...state.messages];
        const last = msgs[msgs.length - 1];
        if (last && last.role === 'assistant') {
          const content = last.content.trim();
          msgs[msgs.length - 1] = {
            ...last,
            content: content ? `${content}\n\n（创作者已暂停推演）` : '（推演已由创作者暂停）',
            metadata: { ...(last.metadata || {}), isPaused: true },
          };
        }
        return { messages: msgs, isGenerating: false };
      });
      showToast('已暂停/取消当前推演', 'info');
    } catch (err) {
      console.error('Failed to abort cowrite:', err);
      set({ isGenerating: false });
    }
  },

  resumeCowrite: async (targetMessageId?: string) => {
    const state = get();
    if (state.isGenerating) return;

    // 1. 寻找目标被暂停的消息 (优先根据传入 ID，或默认最新一条助手消息)
    const msgs = state.messages;
    const targetIdx = targetMessageId
      ? msgs.findIndex((m) => m.id === targetMessageId)
      : msgs.length - 1;

    if (targetIdx < 0) return;
    const targetMsg = msgs[targetIdx];
    if (targetMsg.role !== 'assistant') return;

    // 2. 清理暂停占位标记文本
    const baseText = targetMsg.content
      .replace(/\n*\s*（创作者已暂停推演）\s*$/g, '')
      .replace(/\n*\s*（推演已由创作者暂停）\s*$/g, '')
      .replace(/\n*\s*\*\[创作者已暂停推演\]\*\s*$/g, '')
      .replace(/\n*\s*\*\[已取消\]\*\s*$/g, '')
      .trim();

    if (!baseText) {
      showToast('暂无前文内容，无法执行断点续写', 'warning');
      return;
    }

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
    const provider = state.activeProvider || 'zai-coding-cn';
    const modelId = state.activeModelId || 'glm-5.3-flash';

    if (!sessionId || !currentProject) {
      showToast('缺少当前会话或作品上下文', 'error');
      set({ isGenerating: false });
      return;
    }

    let currentContinuedText = '';
    const endsWithTerminal = /[。？！…\n”」』]$/.test(baseText);

    const unsubscribe = window.api.chat.onStream(({ sessionId: streamSid, chunk }) => {
      if (sessionId && streamSid && streamSid !== sessionId) return;
      currentContinuedText += chunk;
      const startsWithNewline = /^\s*[\r\n]/.test(currentContinuedText);
      const glue = endsWithTerminal && !startsWithNewline ? '\n\n' : '';
      const combined = baseText + glue + currentContinuedText;
      set((s) => ({
        streamText: combined,
        messages: s.messages.map((m, idx) =>
          idx === targetIdx ? { ...m, content: combined } : m
        ),
      }));
    });

    try {
      showToast('正在从断点处恢复推演续写...', 'info');
      const result = await window.api.chat.resumeMessage({
        sessionId,
        messageId: targetMsg.id,
        projectId: currentProject.id,
        activeNodeId: activeNode?.id || undefined,
        provider,
        modelId,
      });

      const totalContent = result?.totalContent || (baseText + currentContinuedText);
      set((s) => ({
        messages: s.messages.map((m, idx) =>
          idx === targetIdx
            ? {
                ...m,
                content: totalContent,
                metadata: { ...(m.metadata || {}), isPaused: false },
              }
            : m
        ),
      }));
      showToast('推演已成功恢复并完成续写', 'success');
    } catch (err: unknown) {
      const errObj = err as { name?: string; message?: string };
      if (errObj?.name === 'AbortError' || String(err).includes('aborted')) {
        console.log('[resumeCowrite] Aborted again by user');
        const startsWithNewline = /^\s*[\r\n]/.test(currentContinuedText);
        const glue = endsWithTerminal && !startsWithNewline ? '\n\n' : '';
        const combined = baseText + glue + currentContinuedText;
        set((s) => ({
          messages: s.messages.map((m, idx) =>
            idx === targetIdx
              ? {
                  ...m,
                  content: `${combined}\n\n（创作者已暂停推演）`,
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
    set({ isAuditing: true });
    try {
      const result = await window.api.agent.audit({ projectId, text });
      set({ violations: result?.violations || [] });
      return result?.violations || [];
    } catch (err) {
      console.error('Audit failed:', err);
      return [];
    } finally {
      set({ isAuditing: false });
    }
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

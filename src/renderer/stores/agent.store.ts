// ============================================================================
// ArchiLore — Zustand Store: Pi Agent Assistant & Audit
// ============================================================================

import { create } from 'zustand';
import type { AuditViolation } from '@shared/types/index.js';

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

interface AgentState {
  isGenerating: boolean;
  isAuditing: boolean;
  streamText: string;
  violations: AuditViolation[];
  messages: AgentChatMessage[];
  activeProvider: string;
  activeModelId: string;

  setActiveModel: (provider: string, modelId: string) => void;

  generateCowrite: (
    projectId: string,
    activeNodeId: string,
    prompt: string,
    onChunk?: (chunk: string) => void,
    overrideProvider?: string,
    overrideModelId?: string
  ) => Promise<string>;

  auditContent: (projectId: string, text: string) => Promise<AuditViolation[]>;
  clearStream: () => void;
  clearViolations: () => void;
  addMessage: (msg: Omit<AgentChatMessage, 'id' | 'timestamp'>) => void;
}

export const useAgentStore = create<AgentState>((set, get) => ({
  isGenerating: false,
  isAuditing: false,
  streamText: '',
  violations: [],
  activeProvider: 'zai-coding-cn',
  activeModelId: 'glm-5.3-flash',
  messages: [
    {
      id: 'init',
      role: 'assistant',
      content: '我是 Pi Agent 筑界助手。在正文中键入 @ 引用角色卡片，或输入指令让我为你推演剧情与检查设定。',
      timestamp: Date.now(),
    },
  ],

  setActiveModel: (provider: string, modelId: string) => {
    set({ activeProvider: provider, activeModelId: modelId });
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
    get().addMessage({ role: 'user', content: prompt });

    const provider = overrideProvider || get().activeProvider || 'zai-coding-cn';
    const modelId = overrideModelId || get().activeModelId || 'glm-5.3-flash';

    // 订阅流式事件
    const unsubscribe = window.api.agent.onStream((chunk) => {
      set((state) => ({ streamText: state.streamText + chunk }));
      if (onChunk) onChunk(chunk);
    });

    try {
      const fullText = await window.api.agent.generate({
        projectId,
        activeNodeId,
        prompt,
        provider,
        modelId,
      });
      get().addMessage({ role: 'assistant', content: fullText });
      return fullText;
    } catch (err) {
      console.error('Agent cowrite error:', err);
      const errMsg = `[生成异常] ${err instanceof Error ? err.message : String(err)}`;
      get().addMessage({ role: 'assistant', content: errMsg });
      return '';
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

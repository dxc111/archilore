import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/stores/toast.store', () => ({ showToast: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
});

it('does not consume a prompt when no model is selected or session creation fails', async () => {
  const createSession = vi.fn().mockRejectedValue(new Error('无法创建会话'));
  vi.stubGlobal('window', { api: { chat: { createSession } } });
  const { useAgentStore } = await import('../../src/renderer/stores/agent.store');
  useAgentStore.setState({ activeModelId: '' });
  expect(await useAgentStore.getState().generateCowrite('book', 'chapter', '保留这段构思')).toBe(false);
  expect(createSession).not.toHaveBeenCalled();
  useAgentStore.setState({ activeModelId: 'author-selected' });
  expect(await useAgentStore.getState().generateCowrite('book', 'chapter', '保留这段构思')).toBe(false);
  expect(useAgentStore.getState().isGenerating).toBe(false);
});

it.each(['completed', 'error', 'paused'] as const)('only marks completed generation as safe to clear (%s)', async (status) => {
  const off = vi.fn();
  vi.stubGlobal('window', { api: {
    chat: {
      onStream: () => off,
      sendMessage: async () => ({ status, fullOutput: '已经写出的草稿', turn: { status, error: status === 'error' ? '连接中断' : null } }),
      listSessions: async () => [],
    },
    outline: { load: async () => ({ projectId: 'book', roots: [] }) },
  } });
  const { useAgentStore } = await import('../../src/renderer/stores/agent.store');
  useAgentStore.setState({ currentSessionId: 'session', messages: [], activeModelId: 'author-selected' });
  expect(await useAgentStore.getState().generateCowrite('book', 'chapter', '保留原始构思')).toBe(status === 'completed');
  expect(useAgentStore.getState().messages.map((message) => message.content)).toEqual(['保留原始构思', '已经写出的草稿']);
  expect(useAgentStore.getState().isGenerating).toBe(false);
  expect(off).toHaveBeenCalledOnce();
});

it('keeps the user message available after a rejected request', async () => {
  vi.stubGlobal('window', { api: { chat: {
    onStream: () => vi.fn(),
    sendMessage: async () => { throw new Error('服务不可用'); },
    listSessions: async () => [],
  } } });
  const { useAgentStore } = await import('../../src/renderer/stores/agent.store');
  useAgentStore.setState({ currentSessionId: 'session', messages: [], activeModelId: 'author-selected' });
  expect(await useAgentStore.getState().generateCowrite('book', 'chapter', '第一行\n第二行构思')).toBe(false);
  expect(useAgentStore.getState().messages[0].content).toBe('第一行\n第二行构思');
  expect(useAgentStore.getState().messages[1].content).toBe('');
  expect(useAgentStore.getState().messages[1].error).toBe('服务不可用');
  expect(useAgentStore.getState().isGenerating).toBe(false);
});

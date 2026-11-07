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

it('saves the page first and sends the cursor as structured material, not inside the prompt', async () => {
  const sendMessage = vi.fn(async () => ({ status: 'completed', fullOutput: '续写', turn: { status: 'completed' } }));
  vi.stubGlobal('window', { api: {
    chat: { onStream: () => vi.fn(), sendMessage, listSessions: async () => [] },
    outline: { load: async () => ({ projectId: 'book', roots: [] }) },
  } });
  const { useEditorStore } = await import('../../src/renderer/stores/editor.store');
  const { useAgentStore } = await import('../../src/renderer/stores/agent.store');
  const order: string[] = [];
  useEditorStore.setState({
    flushEditor: async () => { order.push('flush'); return true; },
    cursorContext: (withSelection: boolean) => ({
      cursor: { nodeId: 'chapter', offset: 4, quoteBefore: '雨落下来' },
      fallbackWindow: { before: '雨落下来', after: '' },
      ...(withSelection ? { selection: { text: '不该带上' } } : {}),
    }),
  });
  sendMessage.mockImplementation(async () => { order.push('send'); return { status: 'completed', fullOutput: '续写', turn: { status: 'completed' } }; });
  useAgentStore.setState({ currentSessionId: 'session', messages: [], activeModelId: 'author-selected' });
  await useAgentStore.getState().generateCowrite('book', 'chapter', '接着写');
  expect(order).toEqual(['flush', 'send']);
  const sent = sendMessage.mock.calls[0][0] as Record<string, unknown>;
  expect(sent.prompt).toBe('接着写');
  expect(sent.cursor).toEqual({ nodeId: 'chapter', offset: 4, quoteBefore: '雨落下来' });
  expect(sent.selection).toBeUndefined();
});

it('marks forks on the author message and switches to the newest end of a branch', async () => {
  vi.stubGlobal('window', { api: {} });
  const { branchMap, newestLeaf } = await import('../../src/renderer/stores/agent.store');
  const at = (id: string, parentId: string | null, role: 'user' | 'assistant', createdAt: string) => ({ id, parentId, role, content: id, sessionId: 's', createdAt, metadata: {}, toolCalls: null, toolCallId: null, tokensCount: 0, isPruned: 0 });
  const all = [
    at('u1', null, 'user', '1'), at('a1', 'u1', 'assistant', '2'),
    at('u2', 'a1', 'user', '3'), at('a2', 'u2', 'assistant', '4'),
    at('u2b', 'a1', 'user', '5'), at('a2b', 'u2b', 'assistant', '6'),
  ];
  const map = branchMap(all as never, [all[0], all[1], all[4], all[5]] as never);
  expect(map.u2b).toEqual({ index: 1, total: 2, siblings: ['u2', 'u2b'] });
  expect(map.u1).toBeUndefined();
  expect(newestLeaf(all as never, 'u2')).toBe('a2');
});

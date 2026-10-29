import { beforeEach, expect, it, vi } from 'vitest';
beforeEach(() => { vi.resetModules(); vi.stubGlobal('localStorage', { getItem: () => null }); });
it('loads the saved default without overwriting a later explicit selection', async () => {
  let resolve: ((model: string) => void) | undefined;
  vi.stubGlobal('window', { api: { byok: { getDefaultModel: vi.fn(() => new Promise<string>((done) => { resolve = done; })) } } });
  const { useAgentStore } = await import('../../src/renderer/stores/agent.store');
  const pending = useAgentStore.getState().setActiveProvider('openai');
  expect(useAgentStore.getState().activeModelId).toBe('');
  resolve?.('saved-model'); await pending;
  expect(useAgentStore.getState().activeModelId).toBe('saved-model');
  const next = useAgentStore.getState().setActiveProvider('openai');
  useAgentStore.getState().setActiveModel('custom', 'explicit-model');
  resolve?.('stale-model'); await next;
  expect(useAgentStore.getState().activeModelId).toBe('explicit-model');
});
it('restores the model recorded on the selected conversation instead of changing provider on restart', async () => {
  vi.stubGlobal('window', { api: { chat: { getActivePath: vi.fn().mockResolvedValue([
    { id: 'draft', role: 'assistant', content: '暂停草稿', metadata: { isPaused: true, turn: { provider: 'openai', modelId: 'saved-model' } } },
  ]) } } });
  const { useAgentStore } = await import('../../src/renderer/stores/agent.store');
  await useAgentStore.getState().selectSession('session');
  expect(useAgentStore.getState().activeProvider).toBe('openai');
  expect(useAgentStore.getState().activeModelId).toBe('saved-model');
  expect(useAgentStore.getState().messages[0].id).toBe('draft');
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { TAURI_COMMANDS, DESKTOP_EVENTS } from '../../src/shared/constants';

const backend = vi.hoisted(() => ({ invoke: vi.fn(), listen: vi.fn(), version: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: backend.invoke }));
vi.mock('@tauri-apps/api/event', () => ({ listen: backend.listen }));
vi.mock('@tauri-apps/api/app', () => ({ getVersion: backend.version }));

beforeEach(() => { vi.resetModules(); vi.resetAllMocks(); });

describe('Tauri desktop contracts', () => {
  it('streams cowrite events to subscribers and stops through the named abort command', async () => {
    let publish: ((event: { payload: { type: string; sessionId: string; delta: string } }) => void) | undefined;
    backend.listen.mockImplementation((_name, callback) => { publish = callback; return Promise.resolve(vi.fn()); });
    backend.invoke.mockImplementation(async (command) => {
      if (command === TAURI_COMMANDS.CHAT_STREAM) {
        publish?.({ payload: { type: 'text', sessionId: 's1', delta: '真实回合' } });
        return { status: 'paused', fullOutput: '真实回合', turn: {} };
      }
      return { success: true };
    });
    const { createTauriApi } = await import('../../src/renderer/platform/tauri-api');
    const api = createTauriApi();
    const received = vi.fn(); const off = api.chat.onStream(received);
    const result = await api.chat.sendMessage({ sessionId: 's1', projectId: 'p', prompt: '写作' });
    expect(result.fullOutput).toBe('真实回合');
    expect(received).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 's1', delta: '真实回合' }));
    await api.chat.abortMessage('s1');
    expect(backend.invoke).toHaveBeenCalledWith(TAURI_COMMANDS.CHAT_ABORT, { sessionId: 's1' });
    off();
  });

  it('reports export completion or real failure to progress listeners', async () => {
    const { createTauriApi } = await import('../../src/renderer/platform/tauri-api');
    const api=createTauriApi(); const progress=vi.fn(); const off=api.export.onProgress(progress);
    backend.invoke.mockResolvedValueOnce({ success: true, outputPath: '/tmp/book.epub', totalWords: 3 });
    await api.export.start({ projectId: 'p', format: 'epub' });
    expect(progress).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'completed', progress: 100 }));
    backend.invoke.mockRejectedValueOnce('写入失败');
    await expect(api.export.start({ projectId: 'p', format: 'epub' })).rejects.toBe('写入失败');
    expect(progress).toHaveBeenLastCalledWith({ status: 'failed', error: '写入失败' });
    off();
  });
  it('reveals the exact exported file and reports file-manager failures', async () => {
    const { createTauriApi } = await import('../../src/renderer/platform/tauri-api');
    const api = createTauriApi();
    await api.export.reveal('/tmp/雾港来信.epub');
    expect(backend.invoke).toHaveBeenCalledWith(TAURI_COMMANDS.EXPORT_REVEAL, { path: '/tmp/雾港来信.epub' });
    backend.invoke.mockRejectedValue('文件已移动');
    await expect(api.export.reveal('/tmp/雾港来信.epub')).rejects.toBe('文件已移动');
  });
  it('keeps file arrays and cancellation, and distinguishes list from refresh results', async () => {
    const { createTauriApi } = await import('../../src/renderer/platform/tauri-api');
    const api = createTauriApi();
    backend.invoke.mockResolvedValueOnce(['/tmp/章节.md']).mockResolvedValueOnce(null);
    expect(await api.dialog.openFile({})).toEqual(['/tmp/章节.md']);
    expect(await api.dialog.openFile({})).toBeNull();
    const models = [{ id: 'available-model', name: 'Available', provider: 'custom' }];
    backend.invoke.mockResolvedValue(models);
    expect(await api.byok.getModels('custom')).toEqual(models);
    expect(await api.byok.fetchRemoteModels('custom')).toEqual({ success: true, models, count: 1 });
  });

  it('registers the listener before sending or resuming and forwards early events', async () => {
    let ready: (() => void) | undefined;
    const received = vi.fn();
    backend.listen.mockImplementation((_name, callback) => new Promise((resolve) => {
      ready = () => { callback({ payload: { type: 'text', delta: '首字' } }); resolve(vi.fn()); };
    }));
    const { createTauriApi } = await import('../../src/renderer/platform/tauri-api');
    const api = createTauriApi();
    const off = api.chat.onStream(received);
    const send = api.chat.sendMessage({ sessionId: 's', projectId: 'p', activeNodeId: 'n', prompt: '写开篇' });
    expect(backend.listen).toHaveBeenCalledWith(DESKTOP_EVENTS.CHAT_STREAM, expect.any(Function));
    expect(backend.invoke).not.toHaveBeenCalled();
    ready?.();
    await send;
    expect(received).toHaveBeenCalledWith({ type: 'text', delta: '首字' });
    expect(backend.invoke).toHaveBeenCalledWith(TAURI_COMMANDS.CHAT_STREAM, { data: expect.objectContaining({ activeNodeId: 'n' }) });
    off();
    await api.chat.resumeMessage({ sessionId: 's', messageId: 'm', projectId: 'p' });
    expect(backend.invoke).toHaveBeenLastCalledWith(TAURI_COMMANDS.CHAT_RESUME, { data: expect.objectContaining({ messageId: 'm' }) });
  });

  it('surfaces backend errors without turning them into cancellation', async () => {
    const { createTauriApi } = await import('../../src/renderer/platform/tauri-api');
    backend.invoke.mockRejectedValue('访问被拒绝');
    await expect(createTauriApi().dialog.openFile({})).rejects.toBe('访问被拒绝');
  });

  it('registers and authorizes every invoked command and native dragging', () => {
    const shell = readFileSync('src-tauri/src/lib.rs', 'utf8');
    const build = readFileSync('src-tauri/build.rs', 'utf8');
    const capability = readFileSync('src-tauri/capabilities/default.json', 'utf8');
    for (const command of Object.values(TAURI_COMMANDS)) {
      expect(shell).toMatch(new RegExp(`::${command}\\b`));
      expect(build).toContain(`"${command}"`);
      expect(capability).toContain(`"allow-${command.replaceAll('_', '-')}"`);
    }
    expect(capability).toContain('core:window:allow-start-dragging');
    const config: { app: { security: { csp: string } } } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
    expect(config.app.security.csp).toContain('connect-src');
    expect(config.app.security.csp).toContain('ipc:');
    expect(readFileSync('src/renderer/index.html', 'utf8')).not.toContain('Content-Security-Policy');
  });
});

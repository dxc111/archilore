import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron', () => ({
  safeStorage: {
    encryptString: vi.fn((s: string) => Buffer.from(s)),
    decryptString: vi.fn((b: Buffer) => b.toString()),
  },
}));

vi.mock('../../src/main/storage/database.js', () => ({
  getDrizzleDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          get: () => null,
        }),
      }),
    }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: () => ({
          run: vi.fn(),
        }),
      }),
    }),
  }),
  schema: {
    apiProviders: {
      provider: 'provider',
      model: 'model',
      baseUrl: 'base_url',
      defaultModel: 'default_model',
      enabled: 'enabled',
    },
  },
}));

import { testConnection } from '../../src/main/agent/llm-client.js';

describe('LLM 端点测试连接 (testConnection) 测试', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('当未提供且未保存 API Key 时，阻断并返回友好错误提示', async () => {
    const result = await testConnection({
      provider: 'openai',
    });

    expect(result.success).toBe(false);
    expect(result.latencyMs).toBe(0);
    expect(result.message).toContain('未提供或未保存 API Key');
  });

  it('针对 DeepSeek 端点，在成功返回 200 时计算往返延迟并返回成功', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
    } as any);

    const result = await testConnection({
      provider: 'deepseek',
      apiKey: 'sk-test-key-12345',
    });

    expect(result.success).toBe(true);
    expect(result.message).toContain('连接成功');
    expect(result.endpoint).toBe('https://api.deepseek.com');
    expect(result.modelUsed).toBe('deepseek-chat');
  });

  it('针对 HTTP 401 鉴权失败，能够细粒度捕获并提示 Key 无效', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: 'Incorrect API key provided' } }),
    } as any);

    const result = await testConnection({
      provider: 'openai',
      apiKey: 'sk-invalid-key',
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain('认证失败 (HTTP 401)');
    expect(result.message).toContain('Incorrect API key provided');
  });

  it('针对 HTTP 429 速率限制或额度不足，返回对应提示', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: 'You exceeded your current quota' } }),
    } as any);

    const result = await testConnection({
      provider: 'deepseek',
      apiKey: 'sk-quota-depleted',
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain('额度不足或限流 (HTTP 429)');
    expect(result.message).toContain('You exceeded your current quota');
  });

  it('自定义端点 (custom) 支持指定自定义 Base URL 且可不填 Key', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'hello' } }] }),
    } as any);
    globalThis.fetch = mockFetch;

    const result = await testConnection({
      provider: 'custom',
      baseUrl: 'http://127.0.0.1:11434/v1',
    });

    expect(result.success).toBe(true);
    expect(result.endpoint).toBe('http://127.0.0.1:11434/v1');
    expect(mockFetch).toHaveBeenCalledWith(
      'http://127.0.0.1:11434/v1/chat/completions',
      expect.objectContaining({ method: 'POST' })
    );
  });
});

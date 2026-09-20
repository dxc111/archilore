import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rmSync, existsSync } from 'fs';

const TEST_DIR = '/tmp/archilore-remote-models-test';

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => TEST_DIR),
  },
  safeStorage: {
    encryptString: vi.fn((s: string) => Buffer.from(s)),
    decryptString: vi.fn((b: Buffer) => b.toString()),
  },
}));

interface MockCachedModelRow {
  provider: string;
  id: string;
  name: string;
  context_window: number | null;
  reasoning: number;
  description: string | null;
  tag: string | null;
}

let mockCachedTable: MockCachedModelRow[] = [];

const mockTx = {
  delete: () => ({
    where: () => ({
      run: () => {
        mockCachedTable = [];
      },
    }),
  }),
  insert: () => ({
    values: (val: any) => ({
      onConflictDoUpdate: () => ({
        run: () => {
          mockCachedTable.push({
            provider: val.provider,
            id: val.id,
            name: val.name,
            context_window: val.contextWindow || null,
            reasoning: val.reasoning || 0,
            description: val.description || null,
            tag: val.tag || null,
          });
        },
      }),
    }),
  }),
};

const mockDrizzle = {
  transaction: (fn: (tx: any) => void) => fn(mockTx),
  select: () => ({
    from: () => ({
      where: () => ({
        all: () => {
          return mockCachedTable.map((r) => ({
            id: r.id,
            name: r.name,
            provider: r.provider,
            contextWindow: r.context_window,
            reasoning: r.reasoning,
            description: r.description,
            tag: r.tag,
          }));
        },
      }),
    }),
  }),
};

vi.mock('../../src/main/storage/database.js', () => ({
  getDatabase: vi.fn(),
  getDrizzleDb: () => mockDrizzle,
  schema: {
    cachedModels: {
      provider: 'provider',
      id: 'id',
    },
  },
  closeDatabase: vi.fn(),
}));

import {
  isTextGenerationModel,
  saveCachedModels,
  getCachedModels,
  getMergedModelsForProvider,
  fetchRemoteModelsForProvider,
} from '../../src/main/agent/remote-models.js';
import type { ModelMeta } from '../../src/shared/models.js';

describe('远程模型在线拉取与降噪过滤测试', () => {
  beforeEach(() => {
    mockCachedTable = [];
    if (existsSync(TEST_DIR)) {
      rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  afterEach(() => {
    mockCachedTable = [];
    vi.restoreAllMocks();
  });

  describe('isTextGenerationModel 智能降噪过滤器', () => {
    it('正确放行对话与创作生成模型', () => {
      const validModels = [
        'gpt-4o',
        'gpt-4.5-preview',
        'o1-preview',
        'o3-mini',
        'deepseek-chat',
        'deepseek-reasoner',
        'claude-3-7-sonnet-20250219',
        'gemini-2.5-pro',
        'glm-5.3-flash',
        'qwen-max',
      ];

      for (const m of validModels) {
        expect(isTextGenerationModel(m)).toBe(true);
      }
    });

    it('准确过滤剔除非文本生成模型（Embedding、Whisper、TTS、图像、老旧废弃模型等）', () => {
      const noiseModels = [
        'text-embedding-3-large',
        'text-embedding-ada-002',
        'whisper-1',
        'tts-1',
        'tts-1-hd',
        'dall-e-3',
        'text-moderation-latest',
        'davinci-002',
        'babbage-002',
        'gpt-4o-realtime-preview',
        'canary-1',
        'audio-preview',
      ];

      for (const m of noiseModels) {
        expect(isTextGenerationModel(m)).toBe(false);
      }
    });
  });

  describe('SQLite 本地模型缓存与合并去重机制', () => {
    it('在无缓存时优雅回退返回官方内置预设模型', () => {
      const presets = getMergedModelsForProvider('deepseek');
      expect(presets.length).toBeGreaterThanOrEqual(2);
      expect(presets.some((m) => m.id === 'deepseek-chat')).toBe(true);
      expect(presets.some((m) => m.id === 'deepseek-reasoner')).toBe(true);
    });

    it('能够将远程拉取的新模型写入 SQLite 并在合并时补充到列表', () => {
      const mockRemote: ModelMeta[] = [
        {
          id: 'deepseek-v3.5-creative',
          name: 'DeepSeek V3.5 创意版',
          provider: 'deepseek',
          contextWindow: 128000,
          reasoning: true,
          tag: '云端同步',
        },
      ];

      saveCachedModels('deepseek', mockRemote);
      const cached = getCachedModels('deepseek');
      expect(cached.length).toBe(1);
      expect(cached[0].id).toBe('deepseek-v3.5-creative');

      const merged = getMergedModelsForProvider('deepseek');
      expect(merged.some((m) => m.id === 'deepseek-v3.5-creative')).toBe(true);
      // 内置预设也依然存在
      expect(merged.some((m) => m.id === 'deepseek-chat')).toBe(true);
    });
  });

  describe('fetchRemoteModelsForProvider 接口直连调用', () => {
    it('当缺失必要 API Key 时阻断并给出明确提示', async () => {
      await expect(
        fetchRemoteModelsForProvider('openai', '')
      ).rejects.toThrow('请先配置并填写 OPENAI 的 API Key');
    });

    it('Anthropic 厂商能够优雅回退并提供友好提示', async () => {
      const res = await fetchRemoteModelsForProvider('anthropic', 'sk-ant-test');
      expect(res.success).toBe(true);
      expect(res.count).toBeGreaterThan(0);
      expect(res.message).toContain('Anthropic 官方未开放公开查询端点');
    });

    it('OpenAI 在线拉取能自动过滤非生成式模型', async () => {
      const mockOpenAIResponse = {
        data: [
          { id: 'gpt-4o' },
          { id: 'o3-mini' },
          { id: 'text-embedding-3-small' },
          { id: 'whisper-1' },
          { id: 'dall-e-3' },
        ],
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => mockOpenAIResponse,
      } as unknown as Response);

      const res = await fetchRemoteModelsForProvider('openai', 'sk-test-openai');
      expect(res.success).toBe(true);
      expect(res.count).toBe(2); // 仅 gpt-4o 与 o3-mini，embedding/whisper/dall-e 过滤
      expect(res.models.some((m) => m.id === 'gpt-4o')).toBe(true);
      expect(res.models.some((m) => m.id === 'text-embedding-3-small')).toBe(false);
    });

    it('OpenRouter 在线拉取能解析 context_length 与思维链', async () => {
      const mockOpenRouterResponse = {
        data: [
          {
            id: 'deepseek/deepseek-r1-distill-qwen-32b',
            name: 'DeepSeek: R1 Distill Qwen 32B',
            context_length: 131072,
            description: 'Reasoning model distilled by DeepSeek',
          },
          {
            id: 'anthropic/claude-3.5-sonnet',
            name: 'Anthropic: Claude 3.5 Sonnet',
            context_length: 200000,
            description: 'Intelligent flagship model',
          },
        ],
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => mockOpenRouterResponse,
      } as unknown as Response);

      const res = await fetchRemoteModelsForProvider('openrouter', 'sk-or-test');
      expect(res.success).toBe(true);
      expect(res.count).toBe(2);
      const distilled = res.models.find((m) => m.id === 'deepseek/deepseek-r1-distill-qwen-32b');
      expect(distilled).toBeDefined();
      expect(distilled?.reasoning).toBe(true);
      expect(distilled?.contextWindow).toBe(131072);

      // 内置预设模型依然保留
      const presetClaude = res.models.find((m) => m.id === 'anthropic/claude-3.5-sonnet');
      expect(presetClaude).toBeDefined();
    });
  });
});

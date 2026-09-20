// ============================================================================
// ArchiLore — 云端模型列表实时拉取与智能降噪服务
// 支持 OpenAI、DeepSeek、OpenRouter、Google Gemini 等官方端点在线同步
// ============================================================================

import { eq } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';
import { getBaseUrl } from './llm-client.js';
import {
  getModelsForProvider,
  normalizeProviderName,
  type ModelMeta,
} from '../../shared/models.js';

// 排除的非生成式 / 向量 / 音频 / 图像等噪声关键词
const EXCLUDED_MODEL_KEYWORDS = [
  'embedding',
  'whisper',
  'tts',
  'dall-e',
  'moderation',
  'babbage',
  'davinci',
  'curie',
  'ada',
  'canary',
  'audio',
  'realtime',
];

/**
 * 判断模型 ID 是否属于文本对话/创作生成类模型
 */
export function isTextGenerationModel(id: string): boolean {
  const lower = id.toLowerCase();
  for (const kw of EXCLUDED_MODEL_KEYWORDS) {
    if (lower.includes(kw)) return false;
  }
  return true;
}

/**
 * 保存拉取到的模型列表到本地 SQLite 缓存 (Drizzle ORM)
 */
export function saveCachedModels(provider: string, models: ModelMeta[]): void {
  const norm = normalizeProviderName(provider);
  const db = getDrizzleDb();

  db.transaction((tx) => {
    tx.delete(schema.cachedModels).where(eq(schema.cachedModels.provider, norm)).run();
    for (const m of models) {
      tx.insert(schema.cachedModels)
        .values({
          provider: norm,
          id: m.id,
          name: m.name,
          contextWindow: m.contextWindow || null,
          reasoning: m.reasoning ? 1 : 0,
          description: m.description || null,
          tag: m.tag || null,
        })
        .onConflictDoUpdate({
          target: [schema.cachedModels.provider, schema.cachedModels.id],
          set: {
            name: m.name,
            contextWindow: m.contextWindow || null,
            reasoning: m.reasoning ? 1 : 0,
            description: m.description || null,
            tag: m.tag || null,
          },
        })
        .run();
    }
  });
}

/**
 * 从本地 SQLite 缓存读取此前同步的远程模型 (Drizzle ORM)
 */
export function getCachedModels(provider: string): ModelMeta[] {
  const norm = normalizeProviderName(provider);
  const db = getDrizzleDb();

  try {
    const rows = db
      .select({
        id: schema.cachedModels.id,
        name: schema.cachedModels.name,
        provider: schema.cachedModels.provider,
        contextWindow: schema.cachedModels.contextWindow,
        reasoning: schema.cachedModels.reasoning,
        description: schema.cachedModels.description,
        tag: schema.cachedModels.tag,
      })
      .from(schema.cachedModels)
      .where(eq(schema.cachedModels.provider, norm))
      .all();

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      provider: r.provider,
      contextWindow: r.contextWindow || undefined,
      reasoning: r.reasoning === 1,
      description: r.description || undefined,
      tag: r.tag || undefined,
    }));
  } catch {
    return [];
  }
}

/**
 * 获取合并后的完整模型列表（预设模型 + 云端拉取缓存模型，去重）
 */
export function getMergedModelsForProvider(provider: string): ModelMeta[] {
  const norm = normalizeProviderName(provider);
  const presets = getModelsForProvider(norm);
  const cached = getCachedModels(norm);

  if (cached.length === 0) {
    return presets;
  }

  // 以 preset 的丰富元数据为主，补充缓存中新发现的模型
  const map = new Map<string, ModelMeta>();

  // 1. 放入缓存拉取的模型
  for (const m of cached) {
    map.set(m.id, m);
  }

  // 2. 用预设模型覆盖（保留官方中文友好名、思维链、tag 标注）
  for (const p of presets) {
    map.set(p.id, p);
  }

  return Array.from(map.values());
}

/**
 * 核心方法：使用用户的 BYOK Key 实时调用各厂商官方 HTTP 接口获取可用模型列表
 */
export async function fetchRemoteModelsForProvider(
  provider: string,
  apiKey: string
): Promise<{
  success: boolean;
  models: ModelMeta[];
  message: string;
  count: number;
}> {
  const norm = normalizeProviderName(provider);
  const trimmedKey = (apiKey || '').trim();

  if (norm !== 'openrouter' && !trimmedKey) {
    throw new Error(`请先配置并填写 ${norm.toUpperCase()} 的 API Key，方可在线拉取云端模型列表`);
  }

  let fetchedModels: ModelMeta[] = [];

  switch (norm) {
    case 'openrouter': {
      // OpenRouter: GET https://openrouter.ai/api/v1/models
      const headers: Record<string, string> = {};
      if (trimmedKey) {
        headers['Authorization'] = `Bearer ${trimmedKey}`;
      }

      const res = await fetch('https://openrouter.ai/api/v1/models', {
        headers,
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        throw new Error(`OpenRouter HTTP 请求失败 (${res.status}): ${await res.text()}`);
      }

      const data = (await res.json()) as {
        data: Array<{
          id: string;
          name?: string;
          context_length?: number;
          description?: string;
        }>;
      };

      fetchedModels = (data.data || []).map((m) => ({
        id: m.id,
        name: m.name || m.id,
        provider: 'openrouter',
        contextWindow: m.context_length,
        reasoning:
          m.id.includes('r1') ||
          m.id.includes('reasoner') ||
          m.id.includes('o1') ||
          m.id.includes('o3'),
        description: m.description,
      }));
      break;
    }

    case 'openai': {
      // OpenAI: GET https://api.openai.com/v1/models
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        throw new Error(`OpenAI 接口报错 (${res.status}): ${await res.text()}`);
      }

      const data = (await res.json()) as { data: Array<{ id: string }> };
      const rawList = data.data || [];

      // 降噪过滤：仅保留 GPT 与推理模型
      const textModels = rawList.filter((m) => isTextGenerationModel(m.id));

      fetchedModels = textModels.map((m) => {
        const isReasoning = m.id.startsWith('o1') || m.id.startsWith('o3') || m.id.startsWith('o4');
        return {
          id: m.id,
          name: m.id,
          provider: 'openai',
          reasoning: isReasoning,
          tag: isReasoning ? '深度推理' : undefined,
        };
      });
      break;
    }

    case 'deepseek': {
      // DeepSeek: GET https://api.deepseek.com/models
      const res = await fetch('https://api.deepseek.com/models', {
        headers: {
          Authorization: `Bearer ${trimmedKey}`,
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        throw new Error(`DeepSeek 接口报错 (${res.status}): ${await res.text()}`);
      }

      const data = (await res.json()) as { data: Array<{ id: string }> };
      const rawList = data.data || [];

      fetchedModels = rawList.map((m) => {
        const isReasoning = m.id.includes('reasoner') || m.id.includes('r1');
        return {
          id: m.id,
          name: m.id === 'deepseek-chat' ? 'DeepSeek-V3' : m.id === 'deepseek-reasoner' ? 'DeepSeek-R1' : m.id,
          provider: 'deepseek',
          contextWindow: 128000,
          reasoning: isReasoning,
          tag: isReasoning ? '深度思考' : '官方对话',
        };
      });
      break;
    }

    case 'google': {
      // Google Gemini: GET https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${trimmedKey}`,
        {
          signal: AbortSignal.timeout(15000),
        }
      );

      if (!res.ok) {
        throw new Error(`Google Gemini 接口报错 (${res.status}): ${await res.text()}`);
      }

      const data = (await res.json()) as {
        models: Array<{
          name: string;
          displayName?: string;
          description?: string;
          inputTokenLimit?: number;
          supportedGenerationMethods?: string[];
        }>;
      };

      const rawList = data.models || [];
      // 过滤支持 generateContent 的模型
      const contentModels = rawList.filter(
        (m) =>
          !m.supportedGenerationMethods ||
          m.supportedGenerationMethods.includes('generateContent')
      );

      fetchedModels = contentModels.map((m) => {
        const cleanId = m.name.replace(/^models\//, '');
        return {
          id: cleanId,
          name: m.displayName || cleanId,
          provider: 'google',
          contextWindow: m.inputTokenLimit || 1000000,
          reasoning: true,
          description: m.description,
        };
      });
      break;
    }

    case 'zai-coding-cn':
    case 'zai': {
      // 智谱 BigModel: 尝试调用模型列表，如不可达则合并 Coding Plan 专享模型
      try {
        const baseUrl =
          norm === 'zai-coding-cn'
            ? 'https://open.bigmodel.cn/api/paas/v4/models'
            : 'https://api.z.ai/api/paas/v4/models';

        const res = await fetch(baseUrl, {
          headers: {
            Authorization: `Bearer ${trimmedKey}`,
          },
          signal: AbortSignal.timeout(8000),
        });

        if (res.ok) {
          const data = (await res.json()) as { data: Array<{ id: string }> };
          if (Array.isArray(data.data) && data.data.length > 0) {
            fetchedModels = data.data.map((m) => ({
              id: m.id,
              name: m.id,
              provider: norm,
              reasoning: true,
              contextWindow: 1000000,
            }));
          }
        }
      } catch {
        // Coding Plan 端点主要为固定专用模型
      }

      // 如果未拉取到或端点不支持 list，自动保底加载全量 GLM Coding Plan 模型
      if (fetchedModels.length === 0) {
        fetchedModels = getModelsForProvider(norm);
      }
      break;
    }

    case 'anthropic': {
      // Anthropic 官方目前未开放模型列表查询端点，返回预设模型并给予友好提示
      fetchedModels = getModelsForProvider('anthropic');
      saveCachedModels('anthropic', fetchedModels);
      return {
        success: true,
        models: fetchedModels,
        message: 'Anthropic 官方未开放公开查询端点，已加载官方推荐完整模型列表。',
        count: fetchedModels.length,
      };
    }

    case 'custom': {
      const baseUrl = getBaseUrl('custom') || 'http://localhost:11434/v1';
      const cleanUrl = baseUrl.replace(/\/+$/, '');
      const url = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;
      const headers: Record<string, string> = {};
      if (trimmedKey) {
        headers['Authorization'] = `Bearer ${trimmedKey}`;
      }

      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(15000),
      });

      if (!res.ok) {
        throw new Error(`自定义端点接口报错 (${res.status}): ${await res.text()}`);
      }

      const data = (await res.json()) as any;
      const rawList = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];

      fetchedModels = rawList.map((m: any) => {
        const modelId = m.id || m.name || String(m);
        const isReasoning =
          modelId.includes('r1') ||
          modelId.includes('reasoner') ||
          modelId.includes('o1') ||
          modelId.includes('o3');
        return {
          id: modelId,
          name: m.name || modelId,
          provider: 'custom',
          contextWindow: m.context_length || 128000,
          reasoning: isReasoning,
          tag: isReasoning ? '深度推理' : '端点模型',
          description: m.description,
        };
      });
      break;
    }

    default: {
      fetchedModels = getModelsForProvider(norm);
      break;
    }
  }

  // 存入 SQLite 缓存
  if (fetchedModels.length > 0) {
    saveCachedModels(norm, fetchedModels);
  }

  // 获取与本地预设合并后的最终模型列表
  const merged = getMergedModelsForProvider(norm);

  return {
    success: true,
    models: merged,
    message: `成功从 ${norm.toUpperCase()} 同步了 ${fetchedModels.length} 个最新可用模型`,
    count: fetchedModels.length,
  };
}

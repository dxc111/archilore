// ============================================================================
// ArchiLore — Pi-AI Provider & BYOK 凭据管理器
// 基于 @earendil-works/pi-ai 统一模型 API + Drizzle ORM 持久化
// ============================================================================

import { safeStorage } from 'electron';
import {
  createModels,
  type Models,
  type Model,
  type Context,
  type AssistantMessageEvent,
} from '@earendil-works/pi-ai';
import { openaiProvider } from '@earendil-works/pi-ai/providers/openai';
import { googleProvider } from '@earendil-works/pi-ai/providers/google';
import { anthropicProvider } from '@earendil-works/pi-ai/providers/anthropic';
import { deepseekProvider } from '@earendil-works/pi-ai/providers/deepseek';
import { openrouterProvider } from '@earendil-works/pi-ai/providers/openrouter';
import { zaiCodingCnProvider } from '@earendil-works/pi-ai/providers/zai-coding-cn';
import { zaiProvider } from '@earendil-works/pi-ai/providers/zai';
import { eq, and } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';

import {
  getDefaultModelForProvider,
  getModelsForProvider,
  normalizeProviderName,
  type ModelMeta,
} from '../../shared/models.js';

let modelsInstance: Models | null = null;

/**
 * 统一归一化 Provider ID，支持智谱与兼容端点别名
 */
export function normalizeProviderId(provider: string): string {
  return normalizeProviderName(provider);
}

// ============================================================================
// BYOK 凭据管理 (系统钥匙串 Keychain / DPAPI + Drizzle ORM)
// ============================================================================

/**
 * 安全保存 API Key 到系统钥匙串（由 Electron safeStorage 加密）。
 */
export function saveApiKey(provider: string, apiKey: string): void {
  const norm = normalizeProviderId(provider);
  const db = getDrizzleDb();
  const encrypted = safeStorage.encryptString(apiKey);
  const base64 = encrypted.toString('base64');

  db.insert(schema.apiProviders)
    .values({
      id: norm,
      provider: norm,
      model: base64,
      enabled: 1,
    })
    .onConflictDoUpdate({
      target: schema.apiProviders.provider,
      set: { model: base64, enabled: 1 },
    })
    .run();

  // 凭据更新后重建 Models 单例
  modelsInstance = null;
}

/**
 * 保存指定 Provider 的默认使用模型
 */
export function saveDefaultModel(provider: string, modelId: string): void {
  const norm = normalizeProviderId(provider);
  const db = getDrizzleDb();
  db.insert(schema.apiProviders)
    .values({
      id: norm,
      provider: norm,
      defaultModel: modelId,
      enabled: 1,
    })
    .onConflictDoUpdate({
      target: schema.apiProviders.provider,
      set: { defaultModel: modelId },
    })
    .run();
}

/**
 * 获取指定 Provider 在本地保存的默认模型
 */
export function getDefaultModel(provider: string): string | null {
  const norm = normalizeProviderId(provider);
  const db = getDrizzleDb();
  const row = db
    .select({ defaultModel: schema.apiProviders.defaultModel })
    .from(schema.apiProviders)
    .where(eq(schema.apiProviders.provider, norm))
    .get();
  return row?.defaultModel || null;
}

/**
 * 保存指定 Provider 的自定义 API Base URL（支持中继/自建/私有部署）
 */
export function saveBaseUrl(provider: string, baseUrl: string): void {
  const norm = normalizeProviderId(provider);
  const db = getDrizzleDb();
  const trimmed = baseUrl.trim();
  db.insert(schema.apiProviders)
    .values({
      id: norm,
      provider: norm,
      baseUrl: trimmed,
      enabled: 1,
    })
    .onConflictDoUpdate({
      target: schema.apiProviders.provider,
      set: { baseUrl: trimmed },
    })
    .run();

  modelsInstance = null;
}

/**
 * 获取指定 Provider 的自定义 API Base URL
 */
export function getBaseUrl(provider: string): string | null {
  const norm = normalizeProviderId(provider);
  const db = getDrizzleDb();
  const row = db
    .select({ baseUrl: schema.apiProviders.baseUrl })
    .from(schema.apiProviders)
    .where(eq(schema.apiProviders.provider, norm))
    .get();
  return row?.baseUrl?.trim() || null;
}

/**
 * 从系统钥匙串获取解密后的 API Key。
 */
export function getApiKey(provider: string): string | null {
  const norm = normalizeProviderId(provider);
  const db = getDrizzleDb();

  const candidates =
    norm === 'zai-coding-cn'
      ? ['zai-coding-cn', 'zhipu', 'zhipu-coding', 'zai']
      : [norm];

  for (const p of candidates) {
    const row = db
      .select({ model: schema.apiProviders.model })
      .from(schema.apiProviders)
      .where(
        and(
          eq(schema.apiProviders.provider, p),
          eq(schema.apiProviders.enabled, 1)
        )
      )
      .get();

    if (row && row.model) {
      try {
        const encrypted = Buffer.from(row.model, 'base64');
        return safeStorage.decryptString(encrypted);
      } catch {
        // continue
      }
    }
  }

  return null;
}

/**
 * 获取已配置的 Provider 状态列表，附带其默认模型与 Base URL 配置。
 */
export function getConfiguredProviders(): Array<{
  provider: string;
  hasKey: boolean;
  enabled: boolean;
  defaultModel: string;
  baseUrl?: string;
}> {
  const supported = [
    'deepseek',
    'openai',
    'custom',
    'zai-coding-cn',
    'google',
    'anthropic',
    'openrouter',
    'zai',
  ];

  return supported.map((p) => {
    const key = getApiKey(p);
    const dbModel = getDefaultModel(p);
    const dbBaseUrl = getBaseUrl(p);
    const defaultModel = dbModel || getDefaultModelForProvider(p);
    return {
      provider: p,
      hasKey: !!key,
      enabled: !!key,
      defaultModel,
      baseUrl: dbBaseUrl || undefined,
    };
  });
}

// ============================================================================
// 测试连接引擎 (Test Connection)
// ============================================================================

export interface TestConnectionParams {
  provider: string;
  apiKey?: string;
  modelId?: string;
  baseUrl?: string;
}

export interface TestConnectionResult {
  success: boolean;
  latencyMs: number;
  message: string;
  modelUsed?: string;
  endpoint?: string;
}

/**
 * 实时探测模型供应商的端点可用性与 Key 有效性，测算往返网络延迟
 */
export async function testConnection(
  params: TestConnectionParams
): Promise<TestConnectionResult> {
  const norm = normalizeProviderId(params.provider);
  const key = (params.apiKey?.trim() || getApiKey(norm) || '').trim();
  const configuredBaseUrl = getBaseUrl(norm);
  let rawBaseUrl = (params.baseUrl?.trim() || configuredBaseUrl || '').trim();

  // 若未指定 baseUrl，使用厂商默认官方端点
  if (!rawBaseUrl) {
    if (norm === 'deepseek') rawBaseUrl = 'https://api.deepseek.com';
    else if (norm === 'openai') rawBaseUrl = 'https://api.openai.com/v1';
    else if (norm === 'zai-coding-cn') rawBaseUrl = 'https://open.bigmodel.cn/api/paas/v4';
    else if (norm === 'zai') rawBaseUrl = 'https://api.z.ai/api/paas/v4';
    else if (norm === 'openrouter') rawBaseUrl = 'https://openrouter.ai/api/v1';
    else if (norm === 'google') rawBaseUrl = 'https://generativelanguage.googleapis.com';
    else if (norm === 'anthropic') rawBaseUrl = 'https://api.anthropic.com';
    else if (norm === 'custom') rawBaseUrl = 'http://localhost:11434/v1';
  }

  // 验证 API Key（对于除 custom 之外的供应商，Key 必须提供）
  if (norm !== 'custom' && !key) {
    return {
      success: false,
      latencyMs: 0,
      message: '未提供或未保存 API Key，请先输入密钥',
      endpoint: rawBaseUrl,
    };
  }

  const effectiveModel =
    params.modelId?.trim() ||
    getDefaultModel(norm) ||
    getDefaultModelForProvider(norm);

  const cleanUrl = rawBaseUrl.replace(/\/+$/, '');
  const startTime = performance.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    let res: Response;

    if (norm === 'google') {
      const url = `${cleanUrl}/v1beta/models?key=${encodeURIComponent(key)}`;
      res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
      });
    } else if (norm === 'anthropic') {
      const url = cleanUrl.endsWith('/v1/messages') ? cleanUrl : `${cleanUrl}/v1/messages`;
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: effectiveModel || 'claude-3-5-sonnet-20241022',
          messages: [{ role: 'user', content: 'hi' }],
          max_tokens: 1,
        }),
        signal: controller.signal,
      });
    } else {
      // 通用 OpenAI 规范端点 (DeepSeek, OpenAI, 智谱, OpenRouter, Custom 等)
      let url = cleanUrl;
      if (!url.endsWith('/chat/completions')) {
        url = `${url}/chat/completions`;
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (key) {
        headers['Authorization'] = `Bearer ${key}`;
      }
      if (norm === 'openrouter') {
        headers['HTTP-Referer'] = 'https://archilore.app';
        headers['X-Title'] = 'ArchiLore';
      }

      const probeModel =
        norm === 'openai' && effectiveModel === 'codex'
          ? 'gpt-4o-mini'
          : effectiveModel;

      res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: probeModel,
          messages: [{ role: 'user', content: 'hi' }],
          max_tokens: 1,
        }),
        signal: controller.signal,
      });
    }

    clearTimeout(timeoutId);
    const latencyMs = Math.round(performance.now() - startTime);

    if (res.ok) {
      return {
        success: true,
        latencyMs,
        message: `连接成功 (响应延迟: ${latencyMs}ms)`,
        modelUsed: effectiveModel,
        endpoint: cleanUrl,
      };
    }

    // 细粒度解析错误
    let errorDetail = '';
    try {
      const errorJson = (await res.json()) as any;
      errorDetail = errorJson?.error?.message || errorJson?.message || '';
    } catch {
      try {
        errorDetail = (await res.text()).slice(0, 200);
      } catch {}
    }

    if (res.status === 401) {
      return {
        success: false,
        latencyMs,
        message: `认证失败 (HTTP 401)：API Key 无效或未授权${errorDetail ? ` (${errorDetail})` : ''}`,
        endpoint: cleanUrl,
        modelUsed: effectiveModel,
      };
    }

    if (res.status === 403) {
      return {
        success: false,
        latencyMs,
        message: `权限不足 (HTTP 403)：端点拒绝访问${errorDetail ? ` (${errorDetail})` : ''}`,
        endpoint: cleanUrl,
        modelUsed: effectiveModel,
      };
    }

    if (res.status === 404) {
      return {
        success: false,
        latencyMs,
        message: `端点或模型未找到 (HTTP 404)：请检查 Base URL 或模型 ID「${effectiveModel}」${errorDetail ? ` (${errorDetail})` : ''}`,
        endpoint: cleanUrl,
        modelUsed: effectiveModel,
      };
    }

    if (res.status === 429) {
      return {
        success: false,
        latencyMs,
        message: `额度不足或限流 (HTTP 429)：${errorDetail || '账户余额已耗尽或超出速率限制'}`,
        endpoint: cleanUrl,
        modelUsed: effectiveModel,
      };
    }

    return {
      success: false,
      latencyMs,
      message: `服务端返回错误 (HTTP ${res.status})${errorDetail ? `: ${errorDetail}` : ''}`,
      endpoint: cleanUrl,
      modelUsed: effectiveModel,
    };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - startTime);
    if (err.name === 'AbortError') {
      return {
        success: false,
        latencyMs,
        message: '连接超时 (超过 15 秒)，请检查网络连接、代理或 Base URL 是否可达',
        endpoint: cleanUrl,
      };
    }
    return {
      success: false,
      latencyMs,
      message: `网络连接异常: ${err.message || '无法建立网络连接'}`,
      endpoint: cleanUrl,
    };
  }
}

// ============================================================================
// Pi-AI Models 实例装配
// ============================================================================

/**
 * 初始化并获取 Pi-AI Models 集合单例。
 * 自动绑定用户自备的 API Key (BYOK) 与自定义 OpenAI-Compatible 代理。
 */
export function getPiModels(): Models {
  if (modelsInstance) return modelsInstance;

  const models = createModels();

  // 注册支持的 Provider 工厂
  models.setProvider(deepseekProvider());
  models.setProvider(openaiProvider());
  models.setProvider(zaiCodingCnProvider()); // 智谱开放平台 GLM Coding Plan (open.bigmodel.cn)
  models.setProvider(zaiProvider());         // Z.AI Coding (国际端点)
  models.setProvider(googleProvider());
  models.setProvider(anthropicProvider());
  models.setProvider(openrouterProvider());

  // 注册通用自定义 OpenAI 兼容 Provider
  const custom = {
    ...openaiProvider(),
    id: 'custom',
    name: 'Custom OpenAI-Compatible',
  };
  models.setProvider(custom);

  modelsInstance = models;
  return modelsInstance;
}

/**
 * 根据 provider 和 modelId 获取 Pi-AI Model 实例。
 * 支持动态派生任何自定义模型 ID，并注入用户设置的 Base URL。
 */
export function resolvePiModel(provider = 'deepseek', modelId?: string): Model<any> {
  const norm = normalizeProviderId(provider);
  const models = getPiModels();

  // 若未指定 modelId，优先读取本地设置的 defaultModel，最后回退到官方推荐默认型号
  const effectiveModelId =
    modelId?.trim() ||
    getDefaultModel(norm) ||
    getDefaultModelForProvider(norm);

  // 1. 尝试直接从 Pi-AI 静态/内建注册表中匹配
  let model: Model<any> | undefined = models.getModel(norm, effectiveModelId);

  // 2. 若未匹配（自定义端点或新灰度版本），通过同厂商模板动态派生
  if (!model) {
    const providerModels = models.getModels(norm);
    if (providerModels.length > 0) {
      const baseModel = providerModels[0];
      model = {
        ...baseModel,
        id: effectiveModelId,
        name: effectiveModelId,
      };
    }
  }

  if (!model) {
    throw new Error(`Provider not supported or no base models available: ${norm}`);
  }

  // 3. 检查是否有用户自定义配置的 Base URL，支持端点重定向与反向代理
  const userBaseUrl = getBaseUrl(norm);
  if (userBaseUrl) {
    return {
      ...model,
      baseUrl: userBaseUrl,
    };
  }

  return model;
}

/**
 * 为指定 Provider 获取调用鉴权参数（优先使用解密的 BYOK Key）。
 */
export function getProviderCallAuth(provider: string): { apiKey?: string } {
  const norm = normalizeProviderId(provider);
  const key = getApiKey(norm);
  if (key) {
    return { apiKey: key };
  }
  return {};
}

// ============================================================================
// ArchiLore — Pi-AI Provider & BYOK 凭据管理器
// 基于 @earendil-works/pi-ai 统一模型 API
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
import { getDatabase } from '../storage/database.js';

let modelsInstance: Models | null = null;

// ============================================================================
// BYOK 凭据管理 (系统钥匙串 Keychain / DPAPI)
// ============================================================================

/**
 * 安全保存 API Key 到系统钥匙串（由 Electron safeStorage 加密）。
 */
export function saveApiKey(provider: string, apiKey: string): void {
  const db = getDatabase();
  const encrypted = safeStorage.encryptString(apiKey);
  const base64 = encrypted.toString('base64');

  db.prepare(`
    INSERT INTO api_providers (id, provider, model, enabled)
    VALUES (?, ?, '', 1)
    ON CONFLICT(provider) DO UPDATE SET enabled = 1
  `).run(provider, provider);

  db.prepare(`
    UPDATE api_providers SET model = ? WHERE provider = ?
  `).run(base64, provider);

  // 凭据更新后重建 Models 单例
  modelsInstance = null;
}

/**
 * 从系统钥匙串获取解密后的 API Key。
 */
export function getApiKey(provider: string): string | null {
  const db = getDatabase();
  const row = db.prepare(
    'SELECT model FROM api_providers WHERE provider = ? AND enabled = 1'
  ).get(provider) as { model: string } | undefined;

  if (!row || !row.model) return null;

  try {
    const encrypted = Buffer.from(row.model, 'base64');
    return safeStorage.decryptString(encrypted);
  } catch {
    return null;
  }
}

/**
 * 获取已配置的 Provider 状态列表。
 */
export function getConfiguredProviders(): Array<{
  provider: string;
  hasKey: boolean;
  enabled: boolean;
}> {
  const db = getDatabase();
  const rows = db.prepare(
    'SELECT provider, model, enabled FROM api_providers'
  ).all() as Array<{ provider: string; model: string; enabled: number }>;

  const configured = new Set(rows.filter((r) => !!r.model).map((r) => r.provider));

  return ['openai', 'google', 'anthropic', 'ollama'].map((provider) => ({
    provider,
    hasKey: configured.has(provider),
    enabled: rows.find((r) => r.provider === provider)?.enabled === 1,
  }));
}

// ============================================================================
// Pi-AI Models 实例装配
// ============================================================================

/**
 * 初始化并获取 Pi-AI Models 集合单例。
 * 自动绑定用户自备的 API Key (BYOK)。
 */
export function getPiModels(): Models {
  if (modelsInstance) return modelsInstance;

  const models = createModels();

  // 注册支持的 Provider 工厂
  models.setProvider(openaiProvider());
  models.setProvider(googleProvider());
  models.setProvider(anthropicProvider());
  models.setProvider(deepseekProvider());
  models.setProvider(openrouterProvider());

  modelsInstance = models;
  return modelsInstance;
}

/**
 * 根据 provider 和 modelId 获取 Pi-AI Model 实例。
 */
export function resolvePiModel(provider = 'openai', modelId?: string): Model<any> {
  const models = getPiModels();
  const defaultModelMap: Record<string, string> = {
    openai: 'gpt-4o-mini',
    google: 'gemini-2.5-flash',
    anthropic: 'claude-3-5-haiku',
    deepseek: 'deepseek-chat',
    openrouter: 'openai/gpt-4o-mini',
  };

  const targetModelId = modelId || defaultModelMap[provider] || 'gpt-4o-mini';
  const model = models.getModel(provider, targetModelId);

  if (!model) {
    // 若特定型号未列在静态表中，尝试从 provider 获取首个可用模型
    const providerModels = models.getModels(provider);
    if (providerModels.length > 0) {
      return providerModels[0];
    }
    throw new Error(`Model not found for provider: ${provider}, model: ${targetModelId}`);
  }

  return model;
}

/**
 * 为指定 Provider 获取调用鉴权参数（优先使用解密的 BYOK Key）。
 */
export function getProviderCallAuth(provider: string): { apiKey?: string } {
  const key = getApiKey(provider);
  if (key) {
    return { apiKey: key };
  }
  return {};
}

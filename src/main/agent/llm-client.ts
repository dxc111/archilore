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
import { zaiCodingCnProvider } from '@earendil-works/pi-ai/providers/zai-coding-cn';
import { zaiProvider } from '@earendil-works/pi-ai/providers/zai';
import { getDatabase } from '../storage/database.js';

import {
  getDefaultModelForProvider,
  getModelsForProvider,
  type ModelMeta,
} from '../../shared/models.js';

let modelsInstance: Models | null = null;

/**
 * 统一归一化 Provider ID，支持智谱别名
 */
export function normalizeProviderId(provider: string): string {
  const p = (provider || '').toLowerCase().trim();
  if (
    p === 'zhipu' ||
    p === 'zhipu-coding' ||
    p === 'glm' ||
    p === 'glm-coding' ||
    p === 'zai-coding' ||
    p === 'zai-coding-cn'
  ) {
    return 'zai-coding-cn';
  }
  if (p === 'zai' || p === 'z.ai') {
    return 'zai';
  }
  return p || 'zai-coding-cn';
}

// ============================================================================
// BYOK 凭据管理 (系统钥匙串 Keychain / DPAPI)
// ============================================================================

/**
 * 安全保存 API Key 到系统钥匙串（由 Electron safeStorage 加密）。
 */
export function saveApiKey(provider: string, apiKey: string): void {
  const norm = normalizeProviderId(provider);
  const db = getDatabase();
  const encrypted = safeStorage.encryptString(apiKey);
  const base64 = encrypted.toString('base64');

  db.prepare(`
    INSERT INTO api_providers (id, provider, model, enabled)
    VALUES (?, ?, '', 1)
    ON CONFLICT(provider) DO UPDATE SET enabled = 1
  `).run(norm, norm);

  db.prepare(`
    UPDATE api_providers SET model = ? WHERE provider = ?
  `).run(base64, norm);

  // 凭据更新后重建 Models 单例
  modelsInstance = null;
}

/**
 * 保存指定 Provider 的默认使用模型
 */
export function saveDefaultModel(provider: string, modelId: string): void {
  const norm = normalizeProviderId(provider);
  const db = getDatabase();
  db.prepare(`
    INSERT INTO api_providers (id, provider, model, default_model, enabled)
    VALUES (?, ?, '', ?, 1)
    ON CONFLICT(provider) DO UPDATE SET default_model = ?
  `).run(norm, norm, modelId, modelId);
}

/**
 * 获取指定 Provider 在本地保存的默认模型
 */
export function getDefaultModel(provider: string): string | null {
  const norm = normalizeProviderId(provider);
  const db = getDatabase();
  const row = db.prepare(
    'SELECT default_model FROM api_providers WHERE provider = ?'
  ).get(norm) as { default_model?: string } | undefined;
  return row?.default_model || null;
}

/**
 * 从系统钥匙串获取解密后的 API Key。
 */
export function getApiKey(provider: string): string | null {
  const norm = normalizeProviderId(provider);
  const db = getDatabase();

  const candidates = norm === 'zai-coding-cn'
    ? ['zai-coding-cn', 'zhipu', 'zhipu-coding', 'zai']
    : [norm];

  for (const p of candidates) {
    const row = db.prepare(
      'SELECT model FROM api_providers WHERE provider = ? AND enabled = 1'
    ).get(p) as { model: string } | undefined;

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
 * 获取已配置的 Provider 状态列表，附带其默认模型配置。
 */
export function getConfiguredProviders(): Array<{
  provider: string;
  hasKey: boolean;
  enabled: boolean;
  defaultModel: string;
}> {
  const supported = [
    'zai-coding-cn',
    'openai',
    'deepseek',
    'google',
    'anthropic',
    'openrouter',
    'zai',
  ];

  return supported.map((p) => {
    const key = getApiKey(p);
    const dbModel = getDefaultModel(p);
    const defaultModel = dbModel || getDefaultModelForProvider(p);
    return {
      provider: p,
      hasKey: !!key,
      enabled: !!key,
      defaultModel,
    };
  });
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
  models.setProvider(zaiCodingCnProvider()); // 智谱开放平台 GLM Coding Plan (open.bigmodel.cn)
  models.setProvider(zaiProvider());         // Z.AI Coding (国际端点)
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
 * 彻底解耦硬编码，支持动态派生任何自定义模型 ID。
 */
export function resolvePiModel(provider = 'zai-coding-cn', modelId?: string): Model<any> {
  const norm = normalizeProviderId(provider);
  const models = getPiModels();

  // 若未指定 modelId，优先读取本地设置的 defaultModel，最后回退到官方推荐默认型号
  const effectiveModelId =
    modelId?.trim() ||
    getDefaultModel(norm) ||
    getDefaultModelForProvider(norm);

  // 1. 尝试直接从 Pi-AI 静态/内建注册表中匹配
  const staticModel = models.getModel(norm, effectiveModelId);
  if (staticModel) {
    return staticModel;
  }

  // 2. 若未匹配（用户自定义模型，如微调或新灰度版本），通过同厂商模板动态派生
  const providerModels = models.getModels(norm);
  if (providerModels.length > 0) {
    const baseModel = providerModels[0];
    return {
      ...baseModel,
      id: effectiveModelId,
      name: effectiveModelId,
    };
  }

  throw new Error(`Provider not supported or no base models available: ${norm}`);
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

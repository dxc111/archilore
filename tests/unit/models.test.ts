import { describe, it, expect } from 'vitest';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  normalizeProviderName,
  PROVIDER_MODELS,
} from '../../src/shared/models.js';

describe('大语言模型注册中心与动态选择测试', () => {
  it('provider ID 只统一大小写与空格，并返回模型列表', () => {
    expect(normalizeProviderName(' ZAI-Coding-CN ')).toBe('zai-coding-cn');
    expect(normalizeProviderName('')).toBe('zai-coding-cn');
    expect(normalizeProviderName('zai')).toBe('zai');
    expect(normalizeProviderName('deepseek')).toBe('deepseek');
    expect(normalizeProviderName('openai')).toBe('openai');
    expect(normalizeProviderName('custom')).toBe('custom');
    expect(normalizeProviderName('ollama')).toBe('ollama');
    expect(getModelsForProvider('ollama')).toEqual([]);
    expect(getDefaultModelForProvider('ollama')).toBe('');

    const glmModels = getModelsForProvider('zai-coding-cn');
    expect(glmModels.length).toBeGreaterThan(0);
    expect(glmModels.some((m) => m.id === 'glm-5.3-flash')).toBe(true);

    const deepseekModels = getModelsForProvider('deepseek');
    expect(deepseekModels.some((m) => m.id === 'deepseek-chat')).toBe(true);
    expect(deepseekModels.some((m) => m.id === 'deepseek-reasoner')).toBe(true);

    const openaiModels = getModelsForProvider('openai');
    expect(openaiModels.some((m) => m.id === 'codex')).toBe(true);

    const customModels = getModelsForProvider('custom');
    expect(customModels.some((m) => m.id === 'default')).toBe(true);
  });

  it('能够准确解析各厂商默认推荐模型', () => {
    expect(getDefaultModelForProvider('zai-coding-cn')).toBe('glm-5.3-flash');
    expect(getDefaultModelForProvider('deepseek')).toBe('deepseek-chat');
    expect(getDefaultModelForProvider('openai')).toBe('gpt-4o-mini');
    expect(getDefaultModelForProvider('custom')).toBe('default');
    expect(getDefaultModelForProvider('google')).toBe('gemini-2.5-flash');
    expect(getDefaultModelForProvider('anthropic')).toBe('claude-3-5-haiku-20241022');
  });

  it('模型元数据包含上下文与思维链标记', () => {
    const meta = findModelMeta('zai-coding-cn', 'glm-5.3-flash');
    expect(meta).toBeDefined();
    expect(meta?.contextWindow).toBe(1000000);
    expect(meta?.reasoning).toBe(true);

    const r1Meta = findModelMeta('deepseek', 'deepseek-reasoner');
    expect(r1Meta).toBeDefined();
    expect(r1Meta?.reasoning).toBe(true);
  });
});

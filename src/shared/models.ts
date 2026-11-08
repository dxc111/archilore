// ============================================================================
// Archilore — 共享：大语言模型元数据与注册中心
// 解耦硬编码，支持各 Provider 主流模型选择、能力参数识别与自定义模型输入
// ============================================================================

export interface ModelMeta {
  id: string;
  name: string;
  provider: string;
  contextWindow?: number;
  maxTokens?: number;
  reasoning?: boolean;
  description?: string;
  tag?: string;
  isDefault?: boolean;
}

export const PROVIDER_MODELS: Record<string, ModelMeta[]> = {
  'zai-coding-cn': [
    {
      id: 'glm-5.3-flash',
      name: 'GLM-5.3-Flash',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '默认 · 快速',
      description: '1M 上下文，速度快，可推理',
      isDefault: true,
    },
    {
      id: 'glm-5.3',
      name: 'GLM-5.3',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '旗舰',
      description: '智谱旗舰，长上下文，可推理',
    },
    {
      id: 'glm-5.3-highspeed',
      name: 'GLM-5.3 Highspeed',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '快速',
      description: 'GLM-5.3 的快速版',
    },
    {
      id: 'glm-5.2',
      name: 'GLM-5.2',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '长文本',
      description: '1M 上下文',
    },
    {
      id: 'glm-5.2-highspeed',
      name: 'GLM-5.2 Highspeed',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '高速版',
      description: 'GLM-5.2 高速版',
    },
    {
      id: 'glm-5-turbo',
      name: 'GLM-5-Turbo',
      provider: 'zai-coding-cn',
      contextWindow: 200000,
      reasoning: true,
      tag: '轻量',
      description: '200K 上下文',
    },
    {
      id: 'glm-4.7',
      name: 'GLM-4.7',
      provider: 'zai-coding-cn',
      contextWindow: 200000,
      reasoning: true,
      tag: '上一代',
      description: '上一代通用模型',
    },
    {
      id: 'glm-4.6v',
      name: 'GLM-4.6V',
      provider: 'zai-coding-cn',
      contextWindow: 128000,
      reasoning: true,
      tag: '图文',
      description: '可以读图',
    },
    {
      id: 'glm-5v-turbo',
      name: 'GLM-5V-Turbo',
      provider: 'zai-coding-cn',
      contextWindow: 128000,
      reasoning: true,
      tag: '图文 · 快速',
      description: '可以读图，速度快',
    },
  ],

  deepseek: [
    {
      id: 'deepseek-chat',
      name: 'DeepSeek-V3',
      provider: 'deepseek',
      contextWindow: 128000,
      reasoning: false,
      tag: '默认',
      description: '通用模型，中文写作好，价格低',
      isDefault: true,
    },
    {
      id: 'deepseek-reasoner',
      name: 'DeepSeek-R1',
      provider: 'deepseek',
      contextWindow: 128000,
      reasoning: true,
      tag: '推理',
      description: '推理模型，先思考再回答，适合理线索、查矛盾',
    },
    {
      id: 'deepseek-v4-flash',
      name: 'DeepSeek V4 Flash',
      provider: 'deepseek',
      contextWindow: 1024000,
      reasoning: true,
      tag: '1M 上下文',
      description: '1M 上下文，速度快',
    },
    {
      id: 'deepseek-v4-pro',
      name: 'DeepSeek V4 Pro',
      provider: 'deepseek',
      contextWindow: 1024000,
      reasoning: true,
      tag: '1M 上下文',
      description: '1M 上下文，能力更强',
    },
  ],

  openai: [
    {
      id: 'gpt-4o-mini',
      name: 'GPT-4o mini',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: false,
      tag: '默认 · 经济',
      description: '速度快、价格低，适合日常伴写',
      isDefault: true,
    },
    {
      id: 'gpt-4o',
      name: 'GPT-4o',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: false,
      tag: '旗舰',
      description: 'OpenAI 通用旗舰',
    },
    {
      id: 'o3-mini',
      name: 'OpenAI o3-mini',
      provider: 'openai',
      contextWindow: 200000,
      reasoning: true,
      tag: '推理',
      description: '推理模型，价格较低',
    },
    {
      id: 'o1',
      name: 'OpenAI o1',
      provider: 'openai',
      contextWindow: 200000,
      reasoning: true,
      tag: '推理',
      description: '推理模型，适合核对设定',
    },
    {
      id: 'gpt-4-turbo',
      name: 'GPT-4 Turbo',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: false,
      tag: '上一代',
      description: '上一代通用模型',
    },
    {
      id: 'codex',
      name: 'OpenAI Codex',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: true,
      tag: '结构化',
      description: '适合按格式生成大纲',
    },
  ],

  google: [
    {
      id: 'gemini-2.5-flash',
      name: 'Gemini 2.5 Flash',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '默认 · 1M 上下文',
      description: '1M 上下文，速度快',
      isDefault: true,
    },
    {
      id: 'gemini-2.5-pro',
      name: 'Gemini 2.5 Pro',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '旗舰',
      description: 'Google 旗舰，长上下文',
    },
    {
      id: 'gemini-2.5-flash-lite',
      name: 'Gemini 2.5 Flash Lite',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '轻量',
      description: '延迟低，价格低',
    },
    {
      id: 'gemini-3.5-flash',
      name: 'Gemini 3.5 Flash',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '预览',
      description: '预览版，可推理、读图',
    },
  ],

  anthropic: [
    {
      id: 'claude-3-5-haiku-20241022',
      name: 'Claude 3.5 Haiku',
      provider: 'anthropic',
      contextWindow: 200000,
      reasoning: true,
      tag: '默认 · 快速',
      description: '速度快，适合日常伴写与润色',
      isDefault: true,
    },
    {
      id: 'claude-3-5-sonnet-20241022',
      name: 'Claude 3.5 Sonnet',
      provider: 'anthropic',
      contextWindow: 200000,
      reasoning: true,
      tag: '文笔好',
      description: 'Anthropic 通用模型，适合正文写作',
    },
    {
      id: 'claude-3-opus-20240229',
      name: 'Claude 3 Opus',
      provider: 'anthropic',
      contextWindow: 200000,
      reasoning: true,
      tag: '上一代旗舰',
      description: 'Anthropic 上一代旗舰',
    },
  ],

  openrouter: [
    {
      id: 'openai/gpt-4o-mini',
      name: 'OpenAI: GPT-4o mini',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '默认 · 经济',
      isDefault: true,
    },
    {
      id: 'openai/gpt-4o',
      name: 'OpenAI: GPT-4o',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '旗舰',
    },
    {
      id: 'anthropic/claude-3.5-sonnet',
      name: 'Claude 3.5 Sonnet',
      provider: 'openrouter',
      contextWindow: 200000,
      tag: '文笔好',
    },
    {
      id: 'deepseek/deepseek-chat',
      name: 'DeepSeek: DeepSeek-V3',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '经济',
    },
    {
      id: 'deepseek/deepseek-r1',
      name: 'DeepSeek: DeepSeek-R1',
      provider: 'openrouter',
      contextWindow: 128000,
      reasoning: true,
      tag: '推理',
    },
    {
      id: 'google/gemini-2.5-flash',
      name: 'Google: Gemini 2.5 Flash',
      provider: 'openrouter',
      contextWindow: 1000000,
      tag: '1M 上下文',
    },
    {
      id: 'meta-llama/llama-3.3-70b-instruct',
      name: 'Meta: Llama 3.3 70B',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '开源',
    },
    {
      id: 'qwen/qwen-2.5-72b-instruct',
      name: 'Qwen: 通义千问 2.5 72B',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '中文',
    },
  ],

  zai: [
    {
      id: 'glm-5.3-flash',
      name: 'GLM-5.3-Flash',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '默认 · 快速',
      isDefault: true,
    },
    {
      id: 'glm-5.3',
      name: 'GLM-5.3',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '旗舰',
    },
    {
      id: 'glm-5.3-highspeed',
      name: 'GLM-5.3 Highspeed',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '快速',
    },
    {
      id: 'glm-5.2',
      name: 'GLM-5.2',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '长文本',
    },
    {
      id: 'glm-4.7',
      name: 'GLM-4.7',
      provider: 'zai',
      contextWindow: 200000,
      reasoning: true,
      tag: '上一代',
    },
  ],

  custom: [
    {
      id: 'default',
      name: '自定义端点默认模型',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: false,
      tag: '默认',
      description: '兼容 OpenAI 接口的本地或中转服务，如 Ollama、vLLM、OneAPI',
      isDefault: true,
    },
    {
      id: 'deepseek-chat',
      name: 'DeepSeek-V3（中转或本地）',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: false,
      tag: 'V3 兼容',
      description: '自己部署或经中转的 DeepSeek-V3',
    },
    {
      id: 'deepseek-reasoner',
      name: 'DeepSeek-R1（中转或本地）',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: true,
      tag: '推理',
      description: '自己部署或经中转的 DeepSeek-R1',
    },
    {
      id: 'qwen2.5-72b-instruct',
      name: 'Qwen 2.5 72B（Ollama 或中转）',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: false,
      tag: '通义千问',
      description: '本地 Ollama 或经中转的通义千问',
    },
  ],
};

/**
 * Provider ID 只取界面提供的固定值，这里只统一大小写和空格；空值回到默认厂商。
 */
export function normalizeProviderName(provider: string): string {
  return (provider || '').toLowerCase().trim() || 'zai-coding-cn';
}

/**
 * 获取指定 Provider 的可选模型列表
 */
export function getModelsForProvider(provider: string): ModelMeta[] {
  const norm = normalizeProviderName(provider);
  return PROVIDER_MODELS[norm] || [];
}

/**
 * 获取指定 Provider 的默认推荐模型 ID
 */
export function getDefaultModelForProvider(provider: string): string {
  const models = getModelsForProvider(provider);
  const def = models.find((m) => m.isDefault);
  return def ? def.id : models[0]?.id || '';
}

/**
 * 获取指定模型详细元数据
 */
export function findModelMeta(provider: string, modelId: string): ModelMeta | undefined {
  const models = getModelsForProvider(provider);
  return models.find((m) => m.id === modelId);
}

/**
 * 获取指定模型的上下文窗口大小 (Tokens)
 * 若未指明或找不到对应元数据，根据模型名特征推断或回退至安全兜底值
 */
export function getModelContextWindow(provider: string, modelId?: string): number {
  const effectiveId = modelId || getDefaultModelForProvider(provider);
  const meta = findModelMeta(provider, effectiveId);
  if (meta?.contextWindow && meta.contextWindow > 0) {
    return meta.contextWindow;
  }

  // 针对常见模型名称的特征推断
  const lower = (effectiveId || '').toLowerCase();
  if (lower.includes('1m') || lower.includes('glm-5') || lower.includes('gemini')) {
    return 1000000;
  }
  if (lower.includes('128k') || lower.includes('deepseek') || lower.includes('gpt-4o')) {
    return 128000;
  }
  if (lower.includes('32k')) {
    return 32768;
  }
  if (lower.includes('16k')) {
    return 16384;
  }
  if (lower.includes('8k')) {
    return 8192;
  }
  if (lower.includes('4k')) {
    return 4096;
  }

  // 本地模型与未知端点安全兜底窗口：8192
  return 8192;
}

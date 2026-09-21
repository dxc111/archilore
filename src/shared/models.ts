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
      tag: '默认 · 极速 200tps',
      description: '1M 超长上下文，吞吐高达 200 tps，支持深度思维链与极速流式生成',
      isDefault: true,
    },
    {
      id: 'glm-5.3',
      name: 'GLM-5.3',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '旗舰深度',
      description: '智谱旗舰长文本深度思考模型，擅长宏大故事世界观自洽与多线叙事编织',
    },
    {
      id: 'glm-5.3-highspeed',
      name: 'GLM-5.3 Highspeed',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '高速通道',
      description: '高并发极速创作响应通道',
    },
    {
      id: 'glm-5.2',
      name: 'GLM-5.2',
      provider: 'zai-coding-cn',
      contextWindow: 1000000,
      reasoning: true,
      tag: '长文本',
      description: '百万 Token 上下文稳健长文创作',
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
      tag: '轻量快速',
      description: '200K 上下文高效生成',
    },
    {
      id: 'glm-4.7',
      name: 'GLM-4.7',
      provider: 'zai-coding-cn',
      contextWindow: 200000,
      reasoning: true,
      tag: '经典稳定',
      description: '成熟稳定的长篇创作主力',
    },
    {
      id: 'glm-4.6v',
      name: 'GLM-4.6V',
      provider: 'zai-coding-cn',
      contextWindow: 128000,
      reasoning: true,
      tag: '图文多模态',
      description: '支持角色立绘视觉分析与图文创作',
    },
    {
      id: 'glm-5v-turbo',
      name: 'GLM-5V-Turbo',
      provider: 'zai-coding-cn',
      contextWindow: 128000,
      reasoning: true,
      tag: '视觉加速',
      description: '多模态视觉理解与解析',
    },
  ],

  deepseek: [
    {
      id: 'deepseek-chat',
      name: 'DeepSeek-V3',
      provider: 'deepseek',
      contextWindow: 128000,
      reasoning: false,
      tag: '官方推荐 · 默认',
      description: '671B MoE 旗舰，中英双语文笔深厚，行文生动自然且极具性价比',
      isDefault: true,
    },
    {
      id: 'deepseek-reasoner',
      name: 'DeepSeek-R1',
      provider: 'deepseek',
      contextWindow: 128000,
      reasoning: true,
      tag: '深度思考',
      description: '长链思维推理模型，完整输出思考过程，擅长悬疑破案、精妙伏笔与严密逻辑推演',
    },
    {
      id: 'deepseek-v4-flash',
      name: 'DeepSeek V4 Flash',
      provider: 'deepseek',
      contextWindow: 1024000,
      reasoning: true,
      tag: '百万超长',
      description: '百万 Token 超长文本快速推理',
    },
    {
      id: 'deepseek-v4-pro',
      name: 'DeepSeek V4 Pro',
      provider: 'deepseek',
      contextWindow: 1024000,
      reasoning: true,
      tag: '进阶长文本',
      description: '百万 Token 旗舰级全书多线编织',
    },
  ],

  openai: [
    {
      id: 'gpt-4o-mini',
      name: 'GPT-4o mini',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: false,
      tag: '极速经济 · 默认',
      description: '超高性价比、低延迟的日常故事伴写与大纲拆解',
      isDefault: true,
    },
    {
      id: 'gpt-4o',
      name: 'GPT-4o',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: false,
      tag: '全能旗舰',
      description: '全能旗舰模型，擅长宏大叙事与文笔细节润色',
    },
    {
      id: 'o3-mini',
      name: 'OpenAI o3-mini',
      provider: 'openai',
      contextWindow: 200000,
      reasoning: true,
      tag: '深度推理',
      description: 'OpenAI 最新高性价比推理模型，擅长复杂伏笔与情节点推演',
    },
    {
      id: 'o1',
      name: 'OpenAI o1',
      provider: 'openai',
      contextWindow: 200000,
      reasoning: true,
      tag: '强逻辑推理',
      description: '极致逻辑推理与复杂设定公理自洽性检查',
    },
    {
      id: 'gpt-4-turbo',
      name: 'GPT-4 Turbo',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: false,
      tag: '经典稳定',
      description: '经典高智力基座模型',
    },
    {
      id: 'codex',
      name: 'OpenAI Codex (通用代码与结构化模型)',
      provider: 'openai',
      contextWindow: 128000,
      reasoning: true,
      tag: '代码/结构生成',
      description: '擅长结构化大纲生成、公理规则逻辑解析与精准约束执行',
    },
  ],

  google: [
    {
      id: 'gemini-2.5-flash',
      name: 'Gemini 2.5 Flash',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '1M 上下文 · 默认',
      description: '百万上下文原生支持，整本长篇小说一键装入，毫秒级流式响应',
      isDefault: true,
    },
    {
      id: 'gemini-2.5-pro',
      name: 'Gemini 2.5 Pro',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '旗舰长文本',
      description: '强大的长文本理解与复杂文学长卷创作模型',
    },
    {
      id: 'gemini-2.5-flash-lite',
      name: 'Gemini 2.5 Flash Lite',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '极致轻量',
      description: '极低延迟快速伴写',
    },
    {
      id: 'gemini-3.5-flash',
      name: 'Gemini 3.5 Flash',
      provider: 'google',
      contextWindow: 1000000,
      reasoning: true,
      tag: '次世代预览',
      description: '新一代多模态推理模型',
    },
  ],

  anthropic: [
    {
      id: 'claude-3-5-haiku-20241022',
      name: 'Claude 3.5 Haiku',
      provider: 'anthropic',
      contextWindow: 200000,
      reasoning: true,
      tag: '极速伴写 · 默认',
      description: '响应极快，文风自然生动，适合高频伴写与段落润色',
      isDefault: true,
    },
    {
      id: 'claude-3-5-sonnet-20241022',
      name: 'Claude 3.5 Sonnet',
      provider: 'anthropic',
      contextWindow: 200000,
      reasoning: true,
      tag: '顶级文学质感',
      description: '业内公认小说文笔最细腻、角色塑造最生动的创作模型',
    },
    {
      id: 'claude-3-opus-20240229',
      name: 'Claude 3 Opus',
      provider: 'anthropic',
      contextWindow: 200000,
      reasoning: true,
      tag: '深度哲思',
      description: '复杂思想与深厚文学厚度',
    },
  ],

  openrouter: [
    {
      id: 'openai/gpt-4o-mini',
      name: 'OpenAI: GPT-4o mini',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '经济快速 · 默认',
      isDefault: true,
    },
    {
      id: 'openai/gpt-4o',
      name: 'OpenAI: GPT-4o',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '全能旗舰',
    },
    {
      id: 'anthropic/claude-3.5-sonnet',
      name: 'Claude 3.5 Sonnet',
      provider: 'openrouter',
      contextWindow: 200000,
      tag: '顶级文笔',
    },
    {
      id: 'deepseek/deepseek-chat',
      name: 'DeepSeek: DeepSeek-V3',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '高性价比',
    },
    {
      id: 'deepseek/deepseek-r1',
      name: 'DeepSeek: DeepSeek-R1',
      provider: 'openrouter',
      contextWindow: 128000,
      reasoning: true,
      tag: '深度思考',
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
      tag: '开源旗舰',
    },
    {
      id: 'qwen/qwen-2.5-72b-instruct',
      name: 'Qwen: 通义千问 2.5 72B',
      provider: 'openrouter',
      contextWindow: 128000,
      tag: '中文强劲',
    },
  ],

  zai: [
    {
      id: 'glm-5.3-flash',
      name: 'GLM-5.3-Flash',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '默认 · 极速',
      isDefault: true,
    },
    {
      id: 'glm-5.3',
      name: 'GLM-5.3',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '旗舰全能',
    },
    {
      id: 'glm-5.3-highspeed',
      name: 'GLM-5.3 Highspeed',
      provider: 'zai',
      contextWindow: 1000000,
      reasoning: true,
      tag: '高速通道',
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
      tag: '经典稳定',
    },
  ],

  custom: [
    {
      id: 'default',
      name: '自定义端点默认模型',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: false,
      tag: '兼容端点 · 默认',
      description: '支持 OneAPI、NewAPI、Ollama、vLLM 等任意兼容 OpenAI 规范的本地或中继端点',
      isDefault: true,
    },
    {
      id: 'deepseek-chat',
      name: 'DeepSeek-V3 (中继/本地)',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: false,
      tag: 'V3 兼容',
      description: '中继或自建部署的 DeepSeek-V3 通用模型',
    },
    {
      id: 'deepseek-reasoner',
      name: 'DeepSeek-R1 (中继/本地)',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: true,
      tag: 'R1 思考',
      description: '中继或自建部署的 DeepSeek-R1 深度推理模型',
    },
    {
      id: 'qwen2.5-72b-instruct',
      name: 'Qwen 2.5 72B (Ollama/中继)',
      provider: 'custom',
      contextWindow: 128000,
      reasoning: false,
      tag: '通义千问',
      description: '本地 Ollama 或中继部署的千问大模型',
    },
  ],
};

/**
 * 统一归一化 Provider ID
 */
export function normalizeProviderName(provider: string): string {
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
  if (
    p === 'custom' ||
    p === 'openai-compatible' ||
    p === 'ollama' ||
    p === 'oneapi' ||
    p === 'newapi'
  ) {
    return 'custom';
  }
  return p || 'zai-coding-cn';
}

/**
 * 获取指定 Provider 的可选模型列表
 */
export function getModelsForProvider(provider: string): ModelMeta[] {
  const norm = normalizeProviderName(provider);
  return PROVIDER_MODELS[norm] || PROVIDER_MODELS['zai-coding-cn'] || [];
}

/**
 * 获取指定 Provider 的默认推荐模型 ID
 */
export function getDefaultModelForProvider(provider: string): string {
  const models = getModelsForProvider(provider);
  const def = models.find((m) => m.isDefault);
  return def ? def.id : models[0]?.id || 'glm-5.3-flash';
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

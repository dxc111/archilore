// ============================================================================
// Archilore — 单元测试：Agent 上下文窗口不足治理与自愈降级套件
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import { getModelContextWindow } from '../../src/shared/models.js';
import {
  calculateDynamicBudgets,
  assemblePrompt,
  TOKEN_BUDGET,
} from '../../src/main/agent/memory/index.js';
import {
  assembleAttentionSinksContext,
  estimateTokens,
} from '../../src/main/agent/chat-session.js';
import {
  isContextExceededError,
  emergencyCompressPrompt,
} from '../../src/main/agent/pi-agent.js';
import type { ChatMessage } from '../../src/shared/types/index.js';

describe('上下文窗口感知与动态预算划分 (Context Awareness & Dynamic Budgets)', () => {
  it('getModelContextWindow：能够准确识别主流模型、特征命名与兜底窗口', () => {
    // 1. 已知官方注册模型
    expect(getModelContextWindow('zai-coding-cn', 'glm-5.3-flash')).toBe(1000000);
    expect(getModelContextWindow('deepseek', 'deepseek-chat')).toBe(128000);
    expect(getModelContextWindow('openai', 'gpt-4o-mini')).toBe(128000);

    // 2. 特征推断（如本地部署或自定义中继模型名称）
    expect(getModelContextWindow('custom', 'llama3-8k')).toBe(8192);
    expect(getModelContextWindow('custom', 'qwen-32k')).toBe(32768);
    expect(getModelContextWindow('custom', 'mistral-4k-instruct')).toBe(4096);
    expect(getModelContextWindow('custom', 'claude-1m-preview')).toBe(1000000);

    // 3. 未知自定义端点兜底安全窗口
    expect(getModelContextWindow('custom', 'unknown-local-model')).toBe(8192);
  });

  it('calculateDynamicBudgets：针对不同窗口尺寸（4K, 8K, 32K, 128K, 1M）自适应分配切片', () => {
    // 1. 针对 4K 小窗口模型 (4096)
    const b4k = calculateDynamicBudgets(4096);
    expect(b4k.generationReserve).toBe(1024); // 最小预留 1024
    expect(b4k.maxInputBudget).toBe(3072); // 4096 - 1024
    expect(b4k.historyBudget).toBeGreaterThan(500);

    // 2. 针对标准 8K 模型 (8192)
    const b8k = calculateDynamicBudgets(8192);
    expect(b8k.generationReserve).toBe(2048); // 8192 * 0.25
    expect(b8k.maxInputBudget).toBe(6144);
    expect(b8k.l0AxiomsBudget).toBeGreaterThanOrEqual(300);
    expect(b8k.historyBudget).toBeGreaterThan(1500);

    // 3. 针对 128K 与 1M 超长窗口模型（软上限 32768 防注意力涣散）
    const b128k = calculateDynamicBudgets(128000);
    expect(b128k.generationReserve).toBe(4096); // 最大预留 4096
    expect(b128k.maxInputBudget).toBe(32768); // 软上限锁定

    const b1m = calculateDynamicBudgets(1000000);
    expect(b1m.maxInputBudget).toBe(32768);
  });
});

describe('Attention Sinks 真实硬预算控制与溢出截断 (Strict Budget Enforcement)', () => {
  const createMockMsg = (
    id: string,
    role: 'user' | 'assistant',
    content: string,
    parentId: string | null = null
  ): ChatMessage => ({
    id,
    sessionId: 'test_session',
    parentId,
    role,
    content,
    tokensCount: estimateTokens(content),
    isPruned: 0,
    metadata: '{}',
    createdAt: new Date().toISOString(),
  });

  it('正常短消息：条数少于保留窗口时全量返回', () => {
    const msgs = [
      createMockMsg('m1', 'user', '第一章大纲设计'),
      createMockMsg('m2', 'assistant', '好的，为您规划三个核心冲突'),
    ];
    const assembled = assembleAttentionSinksContext(msgs, 4000, 4);
    expect(assembled.hasFoldedHistory).toBe(false);
    expect(assembled.messages.length).toBe(2);
    expect(assembled.totalEstimatedTokens).toBeLessThan(4000);
  });

  it('多轮对话且消息正常时：保留首尾并生成中间折叠摘要', () => {
    const msgs = [
      createMockMsg('m1', 'user', '初始目标：撰写地牢逃脱情节'),
      createMockMsg('m2', 'assistant', '第 2 轮推演'),
      createMockMsg('m3', 'user', '第 3 轮：主角获得暗器'),
      createMockMsg('m4', 'assistant', '第 4 轮：守卫发现破绽'),
      createMockMsg('m5', 'user', '第 5 轮：主角动用轻功'),
      createMockMsg('m6', 'assistant', '第 6 轮：成功突围'),
    ];

    const assembled = assembleAttentionSinksContext(msgs, 4000, 3);
    expect(assembled.hasFoldedHistory).toBe(true);
    // 首端 1 条 + 中间折叠 1 条 + 尾端 3 条 = 5 条
    expect(assembled.messages.length).toBe(5);

    const headText = (assembled.messages[0].content[0] as any).text;
    expect(headText).toContain('初始目标：撰写地牢逃脱情节');

    const foldText = (assembled.messages[1].content[0] as any).text;
    expect(foldText).toContain('上下文折叠：以下为会话中间协商过程摘要');
  });

  it('极端超限场景：大量长文本输入下，严格确保总 Token 不突破 maxTokensBudget', () => {
    // 构造每条包含 1000 字的大型消息，共 10 条（总计超过 6000 tokens）
    const longParagraph = '深山古刹之中，风雪呼啸。'.repeat(100);
    const msgs: ChatMessage[] = [];
    for (let i = 1; i <= 10; i++) {
      msgs.push(createMockMsg(`m${i}`, i % 2 === 1 ? 'user' : 'assistant', `第${i}卷段落：${longParagraph}`));
    }

    const strictBudget = 1500;
    const assembled = assembleAttentionSinksContext(msgs, strictBudget, 3);

    // 核心断言：绝对不能超过预算
    expect(assembled.totalEstimatedTokens).toBeLessThanOrEqual(strictBudget);

    // 核心断言：首端锚点必须存在
    expect(assembled.messages.length).toBeGreaterThanOrEqual(2);
    const firstMsgText = (assembled.messages[0].content[0] as any).text;
    expect(firstMsgText).toContain('第1卷段落');

    // 核心断言：最尾端消息必须被截短保留
    const lastMsg = assembled.messages[assembled.messages.length - 1];
    const lastMsgText = (lastMsg.content[0] as any).text;
    expect(lastMsgText).toContain('第10卷段落');
  });
});

describe('错误识别与应急自愈管线 (Error Recognition & Self-Healing)', () => {
  it('isContextExceededError：能够准确识别各类厂商的上下文溢出特征错误', () => {
    // OpenAI / DeepSeek / 智谱等主流报错
    expect(isContextExceededError('BadRequestError: context_length_exceeded')).toBe(true);
    expect(isContextExceededError(new Error('This model maximum context length is 8192 tokens, but you requested 9200'))).toBe(true);
    expect(isContextExceededError({ message: 'prompt is too long for the selected model' })).toBe(true);
    expect(isContextExceededError({ error: { message: 'token limit exceeded, please reduce your prompt' } })).toBe(true);
    expect(isContextExceededError('HTTP 400: request too large for context window')).toBe(true);

    // 非上下文超限错误（如欠费、鉴权失败、限流）必须返回 false
    expect(isContextExceededError(new Error('Incorrect API key provided'))).toBe(false);
    expect(isContextExceededError('Rate limit exceeded: 429 Too Many Requests')).toBe(false);
    expect(isContextExceededError({ message: 'Internal server error 500' })).toBe(false);
    expect(isContextExceededError(null)).toBe(false);
    expect(isContextExceededError(undefined)).toBe(false);
  });

  it('emergencyCompressPrompt：在发生溢出时能够将长 prompt 压缩截短', () => {
    const normalPrompt = '设计一个冷酷的杀手角色。';
    expect(emergencyCompressPrompt(normalPrompt, 500)).toBe(normalPrompt);

    const superLongPrompt = '长篇正文描写...'.repeat(500);
    const compressed = emergencyCompressPrompt(superLongPrompt, 200);

    expect(estimateTokens(compressed)).toBeLessThanOrEqual(300);
    expect(compressed).toContain('因上下文超限已紧急截略前文');
  });
});

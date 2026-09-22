// ============================================================================
// Archilore — 单元测试：作品文风档案与伴写提示词装配 (writing-style.test.ts)
// ============================================================================

import { describe, it, expect } from 'vitest';
import {
  buildCowriteSystemPrompt,
  COWRITE_SYSTEM_PROMPT,
  resolveWritingStyle,
} from '../../src/main/agent/pi-agent.js';
import type { WritingStyleProfile } from '../../src/shared/types/index.js';

describe('作品文风与叙事法则装配器 (buildCowriteSystemPrompt)', () => {
  it('当未提供 writingStyle 时，应平滑回退至默认通用伴写指令', () => {
    const prompt = buildCowriteSystemPrompt('暗夜觉醒', undefined);
    expect(prompt).toBe(COWRITE_SYSTEM_PROMPT);
  });

  it('正确注入第一人称视角与网文短句提速', () => {
    const style: WritingStyleProfile = {
      pov: 'first_person',
      tone: '赛博朋克压抑冷峻，底层挣扎',
      cadence: 'short_impact',
      deAiRigor: 'strict',
      bannedClichés: ['嘴角勾起弧度', '倒吸一口凉气'],
      customStylePrompt: '打斗描写多用机械义体杂音与机油气味',
    };

    const prompt = buildCowriteSystemPrompt('暗夜觉醒', style);

    expect(prompt).toContain('【暗夜觉醒】');
    expect(prompt).toContain('第一人称视角');
    expect(prompt).toContain('赛博朋克压抑冷峻');
    expect(prompt).toContain('网文短句提速');
    expect(prompt).toContain('极严苛白描');
    expect(prompt).toContain('嘴角勾起弧度, 倒吸一口凉气');
    expect(prompt).toContain('打斗描写多用机械义体杂音与机油气味');
    expect(prompt).toContain('[WORLD_AXIOMS]');
  });

  it('正确处理第三人称全知视角与古典仙侠平衡流', () => {
    const style: WritingStyleProfile = {
      pov: 'third_omniscient',
      tone: '古典仙侠，空灵浩瀚',
      cadence: 'balanced',
      deAiRigor: 'standard',
      bannedClichés: [],
    };

    const prompt = buildCowriteSystemPrompt('凡人踏天录', style);

    expect(prompt).toContain('【凡人踏天录】');
    expect(prompt).toContain('第三人称全知视角');
    expect(prompt).toContain('古典仙侠，空灵浩瀚');
    expect(prompt).toContain('自然叙事平衡');
    expect(prompt).not.toContain('绝对禁忌套话黑名单');
  });

  it('当禁忌词含有空白字符时能够正确清洗与过滤', () => {
    const style: WritingStyleProfile = {
      pov: 'third_limited',
      tone: '悬疑推理',
      cadence: 'short_impact',
      deAiRigor: 'standard',
      bannedClichés: ['  天地为之一滞  ', '', '   '],
    };

    const prompt = buildCowriteSystemPrompt('雾夜侦探', style);

    expect(prompt).toContain('[天地为之一滞]');
    expect(prompt).not.toContain('[, ]');
  });
});

describe('分宇宙独立文风解析器 (resolveWritingStyle)', () => {
  it('未提供参数时应返回自洽的默认宇宙文风', () => {
    const resolved = resolveWritingStyle();
    expect(resolved.pov).toBe('third_limited');
    expect(resolved.tone).toBe('爽快果断，强冲突，情节张力充沛');
    expect(resolved.deAiRigor).toBe('strict');
    expect(resolved.bannedClichés.length).toBeGreaterThan(0);
  });

  it('提供显式文风时应直接应用并清洗禁忌词空白', () => {
    const explicit: WritingStyleProfile = {
      pov: 'first_person',
      tone: '冷峻硬核克制',
      cadence: 'balanced',
      deAiRigor: 'standard',
      bannedClichés: ['  倒吸一口凉气  ', '天地为之一滞'],
      customStylePrompt: '聚焦感官与微动作',
    };

    const resolved = resolveWritingStyle(undefined, explicit);
    expect(resolved.pov).toBe('first_person');
    expect(resolved.tone).toBe('冷峻硬核克制');
    expect(resolved.bannedClichés).toContain('倒吸一口凉气');
    expect(resolved.bannedClichés).toContain('天地为之一滞');
    expect(resolved.customStylePrompt).toBe('聚焦感官与微动作');
  });
});

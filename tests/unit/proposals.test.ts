import { describe, expect, it } from 'vitest';
import { backfillReason, insertableDraft, plainReply, recentCharacterStatus, skillReading } from '../../src/shared/manuscript-rules';

describe('story memory wording', () => {
  it('shows the most useful recorded states first', () => {
    expect(recentCharacterStatus({ summary: '调查员', state: { 持有: '铜钥匙', 所在: '旧港', 伤病: '左臂' } })).toBe('所在 旧港 · 伤病 左臂');
    expect(recentCharacterStatus({ summary: '港城调查员' })).toBe('港城调查员');
    expect(recentCharacterStatus({})).toBe('暂无近期状态');
  });
});

describe('整理前情的说明', () => {
  it('分开说没有摘要和改过之后没更新', () => {
    expect(backfillReason({ missing: 0, stale: 1 })).toBe('有 1 章改过之后摘要还没更新，伴写写后面的章节时用不上它们的前情。');
    expect(backfillReason({ missing: 3, stale: 1 })).toContain('3 章还没有摘要，1 章改过之后摘要还没更新');
    expect(backfillReason({ missing: 0, stale: 0 })).toBe('');
  });
});

describe('伴写回复里的 Markdown 记号', () => {
  it('去掉粗体与标题记号，正文标点不动', () => {
    expect(plainReply('## 规划\n1. **第二章 · 官府风波**\n   - **概述**：林霜前往官府。')).toBe('规划\n1. 第二章 · 官府风波\n   - 概述：林霜前往官府。');
    expect(insertableDraft('**“我只想知道。”**她说。')).toBe('“我只想知道。”她说。');
  });
});

describe('写作技法正文', () => {
  it('去掉重复包名的标题与 Markdown 记号', () => {
    expect(skillReading('去套话', '# 去套话\n\n写作时遵守：\n\n1. **不写**套话。')).toBe('写作时遵守：\n\n1. 不写套话。');
    expect(skillReading('悬疑诡计', '## 布线\n线索要公平。')).toBe('布线\n线索要公平。');
  });
});

import { describe, expect, it } from 'vitest';
import { backfillReason, recentCharacterStatus } from '../../src/shared/manuscript-rules';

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

import { describe, expect, it } from 'vitest';
import { recentCharacterStatus } from '../../src/shared/manuscript-rules';

describe('story memory wording', () => {
  it('shows the most useful recorded states first', () => {
    expect(recentCharacterStatus({ summary: '调查员', state: { 持有: '铜钥匙', 所在: '旧港', 伤病: '左臂' } })).toBe('所在 旧港 · 伤病 左臂');
    expect(recentCharacterStatus({ summary: '港城调查员' })).toBe('港城调查员');
    expect(recentCharacterStatus({})).toBe('暂无近期状态');
  });
});

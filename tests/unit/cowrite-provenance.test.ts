import { describe, expect, it } from 'vitest';
import { packetModeLabel, replyIsProse, summarizePacket } from '../../src/shared/cowrite-provenance';
import type { CowritePacketProvenance } from '../../src/shared/types/index';

// 与真机一轮续写记下的来源说明同形：规则与“总是带上”的技法在 S1，“需要时取用”的只在目录
const packet: CowritePacketProvenance = {
  profile: 'long',
  tier: 'full',
  level: 0,
  mode: 'draft',
  layers: [
    { layer: 'S1', included: [{ kind: 'rule', label: '青灯不入官府' }, { kind: 'skill', label: '去套话' }], omitted: [], estimatedTokens: 376 },
    { layer: 'D', included: [{ kind: 'entry', id: 'e1', label: '青灯会' }], omitted: [], estimatedTokens: 26 },
    { layer: 'D', included: [{ kind: 'skill', label: '伏笔回收' }], omitted: [], estimatedTokens: 68 },
    { layer: 'M0', included: [], omitted: [], estimatedTokens: 15 },
    { layer: 'K', included: [{ kind: 'entry', id: 'e1', label: '青灯会' }], omitted: [{ kind: 'character', label: '老周' }], estimatedTokens: 53 },
    { layer: 'P', included: [{ kind: 'scene', id: 'n1', label: '第一章' }, { kind: 'prose_before', id: 'n1', label: '53 字' }], omitted: [], estimatedTokens: 126 },
  ],
  fetched: [],
  skills: [{ name: '去套话', mode: 'always' }, { name: '伏笔回收', mode: 'auto' }],
  usedUnsavedText: false,
  estimatedInput: 1108,
};

describe('cowrite provenance line', () => {
  it('names rules, the scene card and only the technique packs whose text was sent', () => {
    const { included, omitted } = summarizePacket(packet);
    expect(included).toEqual(['规则 1 条', '青灯会', '场景卡', '本章光标前 53 字', '写作技法 去套话']);
    expect(omitted).toEqual(['相关设定：老周']);
  });

  it('names the mode a reply ran in, except plain chat', () => {
    expect(packetModeLabel(packet)).toBe('续写');
    expect(packetModeLabel({ ...packet, mode: 'rewrite' })).toBe('改写');
    expect(packetModeLabel({ ...packet, mode: 'chat' })).toBeNull();
  });

  it('lists the outline that planning carries', () => {
    const planning = { ...packet, mode: 'plan' as const, layers: [{ layer: 'M0', included: [{ kind: 'outline', label: '6 项' }], omitted: [], estimatedTokens: 40 }] };
    expect(summarizePacket(planning).included).toEqual(['大纲 6 项']);
  });

  it('lists on-demand fetched materials and dynamically loaded skills', () => {
    const withFetched: CowritePacketProvenance = {
      ...packet,
      fetched: [
        { tool: 'get_lore', label: '林霜' },
        { tool: 'read_chapter', label: '第二章' },
        { tool: 'use_skill', label: '伏笔回收' },
      ],
    };
    const { included } = summarizePacket(withFetched);
    expect(included).toContain('按需查阅 林霜、第二章');
    expect(included).toContain('写作技法 去套话、伏笔回收');
  });

  it('offers inserting only for replies that are prose drafts', () => {
    expect(replyIsProse('draft')).toBe(true);
    expect(replyIsProse('chat')).toBe(true);
    expect(replyIsProse(undefined)).toBe(true);
    expect(replyIsProse('plan')).toBe(false);
    expect(replyIsProse('check')).toBe(false);
  });
});

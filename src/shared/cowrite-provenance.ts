// ============================================================================
// Archilore — 回复旁“这次带上了”一行的文字（R14、R17）
// ============================================================================

import type { CowritePacketProvenance } from './types/index.js';

const LAYER_LABELS: Record<string, string> = {
  S1: '本书与规则',
  D: '设定目录',
  M0: '前情',
  C: '对话',
  K: '相关设定',
  R: '前文提及',
  P: '本章',
};

const MODE_LABELS: Record<string, string> = {
  draft: '续写',
  rewrite: '改写',
  plan: '规划',
  brainstorm: '构思',
  ask: '查设定',
  check: '核对',
};

/** 这些模式的回复是方案或说明，不是可以插进正文的草稿 */
const NOT_PROSE = new Set(['plan', 'brainstorm', 'ask', 'check']);

export function replyIsProse(mode: string | undefined): boolean {
  return !mode || !NOT_PROSE.has(mode);
}

/** 这一轮按什么做的；对话是默认，不单独标出。入口（如选段气泡）可能与面板上选的不同。 */
export function packetModeLabel(packet: CowritePacketProvenance): string | null {
  return MODE_LABELS[packet.mode] ?? null;
}

/**
 * 一行概括：带上了哪些层、哪些具体条目。
 * 写作技法只算正文真正发出去的（S1 里的）；“需要时取用”且没被取用的只在目录里，不算带上。
 */
export function summarizePacket(packet: CowritePacketProvenance): { included: string[]; omitted: string[] } {
  const included: string[] = [];
  const omitted: string[] = [];
  const skills: string[] = [];
  for (const layer of packet.layers) {
    const label = LAYER_LABELS[layer.layer] ?? layer.layer;
    if (layer.layer === 'S1') {
      const rules = layer.included.filter((i) => i.kind === 'rule').length;
      if (rules > 0) included.push(`规则 ${rules} 条`);
      skills.push(...layer.included.filter((i) => i.kind === 'skill').map((i) => i.label));
    } else if (layer.layer === 'K' && layer.included.length > 0) {
      included.push(layer.included.slice(0, 4).map((i) => i.label).join('、') + (layer.included.length > 4 ? ` 等 ${layer.included.length} 条` : ''));
    } else if (layer.layer === 'M0' && layer.included.some((i) => i.kind === 'outline')) {
      const outline = layer.included.find((i) => i.kind === 'outline');
      if (outline) included.push(`大纲 ${outline.label}`);
    } else if (layer.layer === 'M0' && layer.included.length > 0) {
      const chapters = layer.included.filter((i) => i.kind === 'summary').length;
      const texts = layer.included.filter((i) => i.kind === 'chapter_text').length;
      included.push(texts > 0 ? `前文 ${texts} 章全文` : chapters > 0 ? `前情 ${chapters} 章摘要` : label);
    } else if (layer.layer === 'P') {
      if (layer.included.some((i) => i.kind === 'scene')) included.push('场景卡');
      const before = layer.included.find((i) => i.kind === 'prose_before');
      if (before) included.push(`本章光标前 ${before.label}`);
    } else if (layer.layer === 'R' && layer.included.length > 0) {
      included.push(`前文提及 ${layer.included[0].label}`);
    }
    for (const item of layer.omitted) {
      omitted.push(`${label}：${item.label}`);
    }
  }
  const fetchedLabels: string[] = [];
  for (const item of packet.fetched ?? []) {
    if (!item.label) continue;
    if (item.tool === 'use_skill') {
      skills.push(item.label);
    } else {
      fetchedLabels.push(item.label);
    }
  }
  if (fetchedLabels.length > 0) {
    const uniq = [...new Set(fetchedLabels)];
    included.push(
      `按需查阅 ${uniq.slice(0, 3).join('、')}${uniq.length > 3 ? ` 等 ${uniq.length} 项` : ''}`,
    );
  }
  if (skills.length > 0) included.push(`写作技法 ${[...new Set(skills)].join('、')}`);
  return { included, omitted };
}

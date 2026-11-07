// ============================================================================
// Archilore — 这次带上了什么：每条回复旁的一行来源说明（R14、R17）
// ============================================================================

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CowritePacketProvenance } from '@shared/types/index.js';
import type { BranchInfo } from '../../stores/agent.store';

const LAYER_LABELS: Record<string, string> = {
  S1: '本书与规则',
  D: '设定目录',
  M0: '前情',
  C: '对话',
  K: '相关设定',
  R: '前文提及',
  P: '本章',
};

/** 一行概括：带上了哪些层、哪些具体条目。 */
export function summarizePacket(packet: CowritePacketProvenance): { included: string[]; omitted: string[] } {
  const included: string[] = [];
  const omitted: string[] = [];
  for (const layer of packet.layers) {
    const label = LAYER_LABELS[layer.layer] ?? layer.layer;
    if (layer.layer === 'K' && layer.included.length > 0) {
      included.push(layer.included.slice(0, 4).map((i) => i.label).join('、') + (layer.included.length > 4 ? ` 等 ${layer.included.length} 条` : ''));
    } else if (layer.layer === 'M0' && layer.included.length > 0) {
      const chapters = layer.included.filter((i) => i.kind === 'summary').length;
      const texts = layer.included.filter((i) => i.kind === 'chapter_text').length;
      included.push(texts > 0 ? `前文 ${texts} 章全文` : chapters > 0 ? `前情 ${chapters} 章摘要` : label);
    } else if (layer.layer === 'P') {
      const before = layer.included.find((i) => i.kind === 'prose_before');
      if (before) included.push(`本章光标前 ${before.label}`);
    } else if (layer.layer === 'R' && layer.included.length > 0) {
      included.push(`前文提及 ${layer.included[0].label}`);
    }
    for (const item of layer.omitted) {
      omitted.push(`${label}：${item.label}`);
    }
  }
  if (packet.skills.length > 0) included.push(`写作技法 ${packet.skills.map((s) => s.name).join('、')}`);
  return { included, omitted };
}

export const TurnProvenance: React.FC<{ packet?: CowritePacketProvenance }> = ({ packet }) => {
  const [open, setOpen] = useState(false);
  if (!packet) return null;
  const { included, omitted } = summarizePacket(packet);
  if (included.length === 0 && omitted.length === 0) return null;
  return (
    <div className="max-w-[95%] mt-1 text-[10px] text-zinc-400 dark:text-zinc-500">
      <button type="button" onClick={() => setOpen(!open)} className="text-left hover:text-zinc-600 dark:hover:text-zinc-300">
        这次带上了：{included.join(' · ') || '只有本轮的话'}{omitted.length > 0 ? `；有 ${omitted.length} 项没带上` : ''}
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 pl-2">
          {omitted.map((line) => <li key={line}>没带上 {line}</li>)}
          <li>预计发送约 {Math.round(packet.estimatedInput / 100) / 10}k token{packet.actualInput ? `，厂商实际计 ${Math.round(packet.actualInput / 100) / 10}k` : ''}{packet.level > 0 ? `，精简到第 ${packet.level} 级` : ''}</li>
          {packet.usedUnsavedText && <li>正文还没保存完，用了稿纸上的文字</li>}
        </ul>
      )}
    </div>
  );
};

/** 同一处另起的推演：‹ 2/3 › */
export const BranchSwitcher: React.FC<{ info?: BranchInfo; onSwitch: (messageId: string) => void; disabled?: boolean }> = ({ info, onSwitch, disabled }) => {
  if (!info) return null;
  const go = (delta: number) => {
    const next = info.siblings[info.index + delta];
    if (next) onSwitch(next);
  };
  return (
    <div className="mt-1 flex items-center gap-1 text-[10px] text-zinc-400" aria-label="推演分叉">
      <button type="button" disabled={disabled || info.index === 0} onClick={() => go(-1)} aria-label="上一条推演" className="p-0.5 rounded disabled:opacity-30 hover:text-zinc-700">
        <ChevronLeft className="w-3 h-3" />
      </button>
      <span className="tabular-nums">推演 {info.index + 1}/{info.total}</span>
      <button type="button" disabled={disabled || info.index === info.total - 1} onClick={() => go(1)} aria-label="下一条推演" className="p-0.5 rounded disabled:opacity-30 hover:text-zinc-700">
        <ChevronRight className="w-3 h-3" />
      </button>
    </div>
  );
};

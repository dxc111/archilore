// ============================================================================
// Archilore — 这次带上了什么：每条回复旁的一行来源说明（R14、R17）
// ============================================================================

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CowritePacketProvenance } from '@shared/types/index.js';
import { packetModeLabel, summarizePacket } from '@shared/cowrite-provenance';
import type { BranchInfo } from '../../stores/agent.store';

export const TurnProvenance: React.FC<{ packet?: CowritePacketProvenance }> = ({ packet }) => {
  const [open, setOpen] = useState(false);
  if (!packet) return null;
  const { included, omitted } = summarizePacket(packet);
  const modeLabel = packetModeLabel(packet);
  if (included.length === 0 && omitted.length === 0) return null;
  return (
    <div className="max-w-[95%] mt-1 text-[10px] text-zinc-400 dark:text-zinc-500">
      <button type="button" onClick={() => setOpen(!open)} className="text-left hover:text-zinc-600 dark:hover:text-zinc-300">
        {modeLabel ? `${modeLabel} · ` : ''}这次带上了：{included.join(' · ') || '只有本轮的话'}{omitted.length > 0 ? `；有 ${omitted.length} 项没带上` : ''}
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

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
    <div className="max-w-[95%] mt-1 text-[11px] text-[var(--label-tertiary)]">
      <button type="button" onClick={() => setOpen(!open)} className="text-left hover:text-[var(--label)]">
        {modeLabel ? `${modeLabel} · ` : ''}这次带上了：{included.join(' · ') || '只有本轮的话'}{omitted.length > 0 ? `；有 ${omitted.length} 项没带上` : ''}
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 pl-2">
          {packet.fetched && packet.fetched.length > 0 && (
            <li>按需查阅：{packet.fetched.map((f) => f.label).join('、')}</li>
          )}
          {omitted.map((line) => <li key={line}>没带上 {line}</li>)}
          <li>预计用量约 {Math.round(packet.estimatedInput / 100) / 10}k{packet.actualInput ? `，厂商实际计 ${Math.round(packet.actualInput / 100) / 10}k` : ''}{packet.level > 0 ? `；放不下，精简了 ${packet.level} 级` : ''}</li>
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
    <div className="mt-1 flex items-center gap-1 text-[11px] text-[var(--label-tertiary)]" aria-label="推演分叉">
      <button type="button" disabled={disabled || info.index === 0} onClick={() => go(-1)} aria-label="上一条推演" className="p-0.5 rounded-sm disabled:opacity-30 hover:text-[var(--label)]">
        <ChevronLeft className="w-3 h-3" />
      </button>
      <span className="tabular-nums">推演 {info.index + 1}/{info.total}</span>
      <button type="button" disabled={disabled || info.index === info.total - 1} onClick={() => go(1)} aria-label="下一条推演" className="p-0.5 rounded-sm disabled:opacity-30 hover:text-[var(--label)]">
        <ChevronRight className="w-3 h-3" />
      </button>
    </div>
  );
};

/** 草稿里的常见套话：只提示，不改稿，作者自己决定 */
export const ClicheNote: React.FC<{ cliches?: Array<{ text: string; suggestion: string }> }> = ({ cliches }) => {
  const [open, setOpen] = useState(false);
  if (!cliches || cliches.length === 0) return null;
  return (
    <div className="max-w-[95%] mt-1 text-[11px] text-[var(--warning-ink)] opacity-80">
      <button type="button" onClick={() => setOpen(!open)} className="text-left hover:opacity-100">
        有 {cliches.length} 处常见套话：{cliches.slice(0, 2).map((c) => `「${c.text}」`).join('、')}{cliches.length > 2 ? ' 等' : ''}
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 pl-2 text-[var(--label-tertiary)]">
          {cliches.map((c, i) => <li key={`${c.text}-${i}`}>「{c.text}」：{c.suggestion}</li>)}
        </ul>
      )}
    </div>
  );
};


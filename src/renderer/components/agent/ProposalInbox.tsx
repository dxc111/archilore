// ============================================================================
// Archilore — 待确认的提议：章节整理和伴写给出的状态、线索、设定变化
// 作者采纳前，这些内容不会写入作品。
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Inbox, X } from 'lucide-react';
import { showToast } from '../../stores/toast.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useProjectStore } from '../../stores/project.store';
import { LORE_ENTRY_KIND_LABELS, type LoreEntryKind, type Proposal } from '@shared/types/index.js';

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** 一条提议的作者用语描述。 */
export function describeProposal(kind: Proposal['kind'], payload: Record<string, unknown>): { title: string; detail: string } {
  switch (kind) {
    case 'state':
    case 'relationship':
      return {
        title: `${text(payload.subjectName) || '设定'}：${text(payload.aspect)} → ${text(payload.value)}`,
        detail: [text(payload.nodeTitle) && `从「${text(payload.nodeTitle)}」起`, text(payload.evidence) && `依据：${text(payload.evidence)}`].filter(Boolean).join(' · '),
      };
    case 'thread':
      return payload.action === 'payoff'
        ? { title: `回收线索：${text(payload.description)}`, detail: '确认后这条线索记为已回收' }
        : { title: `埋下伏笔：${text(payload.description)}`, detail: '确认后进入线索清单' };
    case 'entry':
      return {
        title: `新设定（${LORE_ENTRY_KIND_LABELS[(payload.kind as LoreEntryKind) ?? 'custom'] ?? '设定'}）：${text(payload.name)}`,
        detail: text(payload.summary),
      };
    case 'character':
    case 'location':
      return { title: `新${kind === 'character' ? '人物' : '地点'}：${text(payload.name)}`, detail: text(payload.summary) };
    case 'summary':
      return { title: '摘要修改', detail: text(payload.summary) };
    case 'outline_delete':
      return { title: `删除章节：${text(payload.title)}`, detail: '移入回收站，可以恢复' };
    case 'outline_change': {
      const node = (payload.node as Record<string, unknown> | undefined) ?? {};
      const chapters = Array.isArray(payload.chapters) ? (payload.chapters as Array<Record<string, unknown>>) : [];
      const title =
        payload.op === 'batch'
          ? `新建 ${chapters.length} 章：${chapters.slice(0, 3).map((c) => text(c.title)).join('、')}${chapters.length > 3 ? '…' : ''}`
          : payload.op === 'update'
            ? `修改「${text(payload.currentTitle)}」${text(node.title) ? ` → ${text(node.title)}` : ''}`
            : `新建：${text(node.title)}`;
      const into = payload.op !== 'update' && text(payload.parentTitle) ? `（放进「${text(payload.parentTitle)}」）` : '';
      return { title: `大纲改动 · ${title}${into}`, detail: text(payload.summary) || text(node.synopsis) };
    }
    default:
      return { title: '提议', detail: '' };
  }
}

interface RowProps {
  proposal: Proposal;
  onDone: (id: string, accepted: boolean) => void;
}

export const ProposalRow: React.FC<RowProps> = ({ proposal, onDone }) => {
  const [busy, setBusy] = useState(false);
  const { title, detail } = describeProposal(proposal.kind, proposal.payload);
  const act = async (accept: boolean) => {
    setBusy(true);
    try {
      if (accept) await window.api.proposals.accept(proposal.id);
      else await window.api.proposals.reject(proposal.id);
      if (accept && (proposal.kind === 'outline_change' || proposal.kind === 'outline_delete')) {
        const projectId = useProjectStore.getState().currentProject?.id;
        if (projectId) await useOutlineStore.getState().loadOutline(projectId);
      }
      onDone(proposal.id, accept);
    } catch (error: unknown) {
      showToast(`${accept ? '采纳' : '放弃'}失败：${String(error)}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60">
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-medium text-zinc-800 dark:text-zinc-100 break-words">{title}</p>
        {detail && <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">{detail}</p>}
      </div>
      <button type="button" disabled={busy} onClick={() => void act(true)} aria-label="采纳" className="p-1 rounded text-[var(--accent,#5671CB)] hover:bg-[#5671CB]/10 disabled:opacity-50">
        <Check className="w-3.5 h-3.5" />
      </button>
      <button type="button" disabled={busy} onClick={() => void act(false)} aria-label="放弃" className="p-1 rounded text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60 dark:hover:bg-zinc-700 disabled:opacity-50">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

/** 伴写面板顶部的待确认清单。章节整理完成时自动刷新。 */
export const ProposalInbox: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [items, setItems] = useState<Proposal[]>([]);
  const [open, setOpen] = useState(false);

  const reload = useCallback(async () => {
    try {
      setItems(await window.api.proposals.list(projectId, 'pending'));
    } catch {
      setItems([]);
    }
  }, [projectId]);

  useEffect(() => {
    void reload();
    const stop = window.api.memory.onUpdated((event) => {
      // 提示由编辑器统一发出，这里只刷新清单
      if (event.projectId === projectId) void reload();
    });
    return stop;
  }, [projectId, reload]);

  if (items.length === 0) return null;
  return (
    <div className="border-b border-[var(--separator)] px-2.5 py-1.5">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-300">
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        <Inbox className="w-3.5 h-3.5" />
        <span>待确认</span>
        <span className="text-[10px] px-1.5 rounded-full bg-[#5671CB]/10 text-[#5671CB] font-mono">{items.length}</span>
      </button>
      {open && (
        <div className="mt-1 max-h-56 overflow-y-auto">
          {items.map((p) => (
            <ProposalRow key={p.id} proposal={p} onDone={(id) => setItems((list) => list.filter((x) => x.id !== id))} />
          ))}
        </div>
      )}
    </div>
  );
};

/** 伴写回复里的设定或状态提议（已写入待确认清单，按 id 采纳）。 */
export const SessionProposalCard: React.FC<{ proposalId: string; kind: Proposal['kind']; payload: Record<string, unknown> }> = ({ proposalId, kind, payload }) => {
  const projectId = useProjectStore((state) => state.currentProject?.id);
  const [settled, setSettled] = useState<'accepted' | 'rejected' | null>(null);
  // 重新打开会话时，卡片按库里的状态显示，已处理过的不再给按钮
  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    window.api.proposals
      .list(projectId)
      .then((rows) => {
        const status = rows.find((row) => row.id === proposalId)?.status;
        if (!cancelled && (status === 'accepted' || status === 'rejected')) setSettled(status);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, proposalId]);
  if (settled) {
    return <p className="text-[10px] text-zinc-400 px-2">{settled === 'accepted' ? '已采纳' : '已放弃'}：{describeProposal(kind, payload).title}</p>;
  }
  const proposal: Proposal = {
    id: proposalId,
    projectId: '',
    kind,
    payload,
    sourceKind: 'session',
    sourceId: null,
    nodeId: null,
    status: 'pending',
    createdAt: '',
    updatedAt: '',
  };
  return (
    <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 shadow-xs">
      <ProposalRow
        proposal={proposal}
        onDone={(_, accepted) => setSettled(accepted ? 'accepted' : 'rejected')}
      />
    </div>
  );
};

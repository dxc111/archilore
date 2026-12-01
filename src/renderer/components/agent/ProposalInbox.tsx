// ============================================================================
// Archilore — 待确认的提议：章节整理和伴写给出的状态、线索、设定变化
// 作者采纳前，这些内容不会写入作品。
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Inbox, X } from 'lucide-react';
import { showError } from '../../stores/toast.store';
import { useOutlineStore } from '../../stores/outline.store';
import { usePlanStore } from '../../stores/plan.store';
import { useProjectStore } from '../../stores/project.store';
import { IconButton, Tag } from '../ui';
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
        : { title: `埋下线索：${text(payload.description)}`, detail: '确认后进入线索清单' };
    case 'thread_touch': {
      const kindMap: Record<string, string> = {
        plant: '埋设',
        advance: '推进',
        hint: '暗示',
        resolve: '回收',
        drop: '放弃',
      };
      const k = kindMap[text(payload.kind)] ?? '推进';
      return {
        title: `线索${k}（${text(payload.nodeTitle) || '当前章'}）`,
        detail: text(payload.note),
      };
    }
    case 'premise':
      return {
        title: '修改全书总纲',
        detail: text(payload.summary) || text(payload.premise),
      };
    case 'beats': {
      const list = Array.isArray(payload.beats) ? payload.beats : [];
      return {
        title: `为「${text(payload.nodeTitle) || '本章'}」提议 ${list.length} 条节拍`,
        detail: text(payload.summary) || list.slice(0, 2).map((b) => (typeof b === 'string' ? b : text((b as Record<string, unknown>).text))).join('；'),
      };
    }
    case 'beat_status':
      return {
        title: `更新节拍状态 → ${text(payload.status)}`,
        detail: text(payload.reason),
      };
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
      if (accept) {
        const projectId = useProjectStore.getState().currentProject?.id;
        if (projectId) {
          if (proposal.kind === 'outline_change' || proposal.kind === 'outline_delete') {
            await useOutlineStore.getState().loadOutline(projectId);
          } else if (proposal.kind === 'premise') {
            await useProjectStore.getState().openProject(projectId);
          } else if (proposal.kind === 'beats' || proposal.kind === 'beat_status') {
            await usePlanStore.getState().fetchProjectBeats(projectId);
          }
        }
      }
      onDone(proposal.id, accept);
    } catch (error: unknown) {
      showError(accept ? '采纳' : '放弃', error);
    } finally {
      setBusy(false);
    }
  };
  const diffPair = (() => {
    if (proposal.kind === 'premise' && text(proposal.payload.currentPremise)) {
      return {
        before: text(proposal.payload.currentPremise),
        after: text(proposal.payload.premise),
      };
    }
    if (proposal.kind === 'outline_change' && proposal.payload.op === 'update') {
      const node = (proposal.payload.node as Record<string, unknown> | undefined) ?? {};
      const before = text(proposal.payload.currentSynopsis);
      const after = text(node.synopsis);
      if (before && after && before !== after) {
        return { before, after };
      }
    }
    return null;
  })();

  return (
    <div className="rounded-md px-2 py-1.5 hover:bg-[var(--fill-quaternary)] space-y-1.5">
      <div className="flex items-start gap-1">
        <div className="flex-1 min-w-0 pt-0.5">
          <p className="text-[12.5px] font-medium leading-snug text-[var(--label)] break-words">{title}</p>
          {detail && !diffPair && (
            <p className="text-[11px] leading-relaxed text-[var(--label-tertiary)] mt-0.5 line-clamp-2">{detail}</p>
          )}
        </div>
        <IconButton label="采纳" size="sm" tone="accent" disabled={busy} onClick={() => void act(true)}>
          <Check />
        </IconButton>
        <IconButton label="放弃" size="sm" disabled={busy} onClick={() => void act(false)}>
          <X />
        </IconButton>
      </div>
      {diffPair && (
        <div className="grid grid-cols-2 gap-1.5 text-[11px] leading-relaxed">
          <div className="rounded bg-[var(--surface)] p-2 border border-[var(--separator)]">
            <div className="text-[10px] text-[var(--label-tertiary)] mb-0.5">原有</div>
            <p className="text-[var(--label-secondary)] whitespace-pre-wrap line-clamp-4">{diffPair.before}</p>
          </div>
          <div className="rounded bg-[var(--content)] p-2 border border-accent/30">
            <div className="text-[10px] text-accent-ink mb-0.5">提议</div>
            <p className="text-[var(--label)] whitespace-pre-wrap line-clamp-4">{diffPair.after}</p>
          </div>
        </div>
      )}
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

  // Group multi-item batches by groupId so authors can accept/reject a whole expand/reconcile set.
  const groupCounts = new Map<string, number>();
  for (const item of items) {
    if (item.groupId) groupCounts.set(item.groupId, (groupCounts.get(item.groupId) ?? 0) + 1);
  }
  const seenGroups = new Set<string>();

  const actGroup = async (groupId: string, accept: boolean) => {
    try {
      if (accept) {
        await window.api.read.acceptProposalGroup(projectId, groupId);
        await useOutlineStore.getState().loadOutline(projectId);
        await usePlanStore.getState().fetchProjectBeats(projectId);
        await useProjectStore.getState().openProject(projectId);
      } else {
        await window.api.read.rejectProposalGroup(projectId, groupId);
      }
      await reload();
    } catch (error: unknown) {
      showError(accept ? '整组采纳' : '整组放弃', error);
    }
  };

  return (
    <div className="border-b border-[var(--separator)] px-2.5 py-1.5">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 rounded-sm py-0.5 text-xs text-[var(--label-secondary)] hover:text-[var(--label)]">
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        <Inbox className="w-3.5 h-3.5" />
        <span>待确认</span>
        <Tag tone="accent" className="tabular-nums">{items.length}</Tag>
      </button>
      {open && (
        <div className="mt-1 max-h-64 overflow-y-auto space-y-1">
          {items.map((p) => {
            const gid = p.groupId ?? null;
            const showGroupHeader = Boolean(gid && (groupCounts.get(gid) ?? 0) >= 2 && !seenGroups.has(gid));
            if (gid) seenGroups.add(gid);
            return (
              <React.Fragment key={p.id}>
                {showGroupHeader && gid && (
                  <div className="flex items-center justify-between px-2 py-1 rounded bg-[var(--surface)] text-[11px] text-[var(--label-secondary)]">
                    <span>同批提议（{groupCounts.get(gid)} 条）</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void actGroup(gid, true)}
                        className="text-accent-ink hover:underline cursor-pointer"
                      >
                        整组采纳
                      </button>
                      <button
                        type="button"
                        onClick={() => void actGroup(gid, false)}
                        className="text-[var(--label-tertiary)] hover:underline cursor-pointer"
                      >
                        整组放弃
                      </button>
                    </div>
                  </div>
                )}
                <ProposalRow proposal={p} onDone={(id) => setItems((list) => list.filter((x) => x.id !== id))} />
              </React.Fragment>
            );
          })}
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
    return <p className="text-[11px] text-[var(--label-tertiary)] px-2">{settled === 'accepted' ? '已采纳' : '已放弃'}：{describeProposal(kind, payload).title}</p>;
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
    <div className="ui-card p-1.5">
      <ProposalRow
        proposal={proposal}
        onDone={(_, accepted) => setSettled(accepted ? 'accepted' : 'rejected')}
      />
    </div>
  );
};

import React, { useState } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import type { ForeshadowingProposalPayload, OutlineDeletionPayload } from '@shared/types/index.js';

function ConfirmRow({
  text,
  confirmLabel,
  doneText,
  dismissKey,
  onConfirm,
}: {
  text: string;
  confirmLabel: string;
  doneText: string;
  dismissKey: string;
  onConfirm: () => Promise<void>;
}) {
  const dismissed = useAgentStore((state) => state.dismissedProposalKeys.includes(dismissKey));
  const dismissProposal = useAgentStore((state) => state.dismissProposal);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (dismissed) return null;
  if (done) {
    return <p className="mt-1 text-[11px] text-zinc-500">{doneText}</p>;
  }

  return (
    <div className="mt-2 w-full max-w-[95%] rounded-xl bg-zinc-50 px-3 py-2 dark:bg-[#141517]">
      <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">{text}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onConfirm()
              .then(() => setDone(true))
              .catch((err: unknown) => {
                showToast(err instanceof Error ? err.message : '没有写成', 'error');
              })
              .finally(() => setBusy(false));
          }}
          className="cursor-pointer rounded-lg bg-accent px-2.5 py-1 text-[11px] text-white disabled:opacity-60"
        >
          {busy ? '正在写入' : confirmLabel}
        </button>
        <button
          type="button"
          onClick={() => dismissProposal(dismissKey)}
          className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] text-zinc-500"
        >
          放弃
        </button>
      </div>
    </div>
  );
}

export function ForeshadowConfirm({ proposal, messageId }: { proposal: ForeshadowingProposalPayload; messageId: string }) {
  const projectId = useProjectStore((state) => state.currentProject?.id);
  const verb = proposal.action === 'payoff' ? '回收这条伏笔' : '记下这条伏笔';
  return (
    <ConfirmRow
      text={`${verb}：${proposal.description}`}
      confirmLabel={proposal.action === 'payoff' ? '回收' : '记下'}
      doneText={proposal.action === 'payoff' ? '已回收这条伏笔' : '已记下这条伏笔'}
      dismissKey={`${messageId}:foreshadow:${proposal.nodeId}:${proposal.description}`}
      onConfirm={async () => {
        if (!projectId) throw new Error('没有打开的作品');
        await window.api.chat.acceptForeshadowing({ projectId, proposal });
      }}
    />
  );
}

export function OutlineDeletionConfirm({ proposal, messageId }: { proposal: OutlineDeletionPayload; messageId: string }) {
  const projectId = useProjectStore((state) => state.currentProject?.id);
  const loadOutline = useOutlineStore((state) => state.loadOutline);
  return (
    <ConfirmRow
      text={`把「${proposal.title}」移入回收站？`}
      confirmLabel="移入回收站"
      doneText="已移入回收站"
      dismissKey={`${messageId}:outline-delete:${proposal.nodeId}`}
      onConfirm={async () => {
        if (!projectId) throw new Error('没有打开的作品');
        const result = await window.api.chat.acceptOutlineDeletion({ projectId, nodeId: proposal.nodeId });
        if (!result.deleted) throw new Error('没有找到这一章');
        await loadOutline(projectId);
      }}
    />
  );
}

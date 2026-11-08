import React, { useState } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { showError } from '../../stores/toast.store';
import { Button } from '../ui';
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
    return <p className="mt-1 text-[11px] text-[var(--label-tertiary)]">{doneText}</p>;
  }

  return (
    <div className="ui-card mt-2 w-full max-w-[95%]">
      <p className="text-[13px] leading-relaxed text-[var(--label)]">{text}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={() => dismissProposal(dismissKey)}>
          放弃
        </Button>
        <Button
          variant="primary"
          size="sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onConfirm()
              .then(() => setDone(true))
              .catch((err: unknown) => {
                showError(confirmLabel, err);
              })
              .finally(() => setBusy(false));
          }}
        >
          {busy ? '正在写入…' : confirmLabel}
        </Button>
      </div>
    </div>
  );
}

export function ForeshadowConfirm({ proposal, messageId }: { proposal: ForeshadowingProposalPayload; messageId: string }) {
  const projectId = useProjectStore((state) => state.currentProject?.id);
  const verb = proposal.action === 'payoff' ? '回收这条线索' : '记下这条线索';
  return (
    <ConfirmRow
      text={`${verb}：${proposal.description}`}
      confirmLabel={proposal.action === 'payoff' ? '回收' : '记下'}
      doneText={proposal.action === 'payoff' ? '已回收这条线索' : '已记下这条线索'}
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

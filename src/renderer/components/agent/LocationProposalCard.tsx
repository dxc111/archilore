// ============================================================================
// Archilore — 地点提议卡 (LocationProposalCard.tsx)
// 作者核对并采纳后才写入地点档案；也可以只设为本章地点
// ============================================================================

import React, { useState } from 'react';
import {
  MapPin,
  Check,
  Edit3,
  Loader2,
  X,
} from 'lucide-react';
import { useLocationStore } from '../../stores/location.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { AgentActionMenu } from './AgentActionMenu';
import { ProposalDetails } from './ProposalDetails';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Tag } from '../ui';
import type { LocationProposalPayload } from '@shared/types/index.js';
import { LOCATION_TYPE_LABELS } from '@shared/types/location';

interface LocationProposalCardProps {
  proposal: LocationProposalPayload;
  /** 提议所在的伴写回复；丢弃只作用于这一条，不按名字全局屏蔽 */
  messageId: string;
  onAccepted?: (locationId: string) => void;
}

export const LocationProposalCard: React.FC<LocationProposalCardProps> = ({
  proposal,
  messageId,
  onAccepted,
}) => {
  const { currentProject } = useProjectStore();
  const { activeNode, updateNode } = useOutlineStore();
  const { fetchLocations, openCreateLocationModal } = useLocationStore();
  const dismissKey = `${messageId}:location:${proposal.name}`;
  const dismissed = useAgentStore((state) => state.dismissedProposalKeys.includes(dismissKey));
  const dismissProposal = useAgentStore((state) => state.dismissProposal);

  const [isAccepted, setIsAccepted] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);

  if (isDismissed || dismissed) return null;

  const handleAccept = async () => {
    if (!currentProject) return;
    setIsAccepting(true);
    try {
      const created = await window.api.chat.acceptLocationProposal({
        projectId: currentProject.id,
        proposal,
      });

      setIsAccepted(true);
      await fetchLocations(currentProject.id);
      showToast(`已采纳「${proposal.name}」`, 'success');
      onAccepted?.(created.id);
    } catch (err) {
      console.error('Accept location proposal failed:', err);
      showError('采纳地点', err);
    } finally {
      setIsAccepting(false);
    }
  };

  const handleSetToCurrentChapter = async () => {
    if (!currentProject || !activeNode) return;
    try {
      await updateNode(activeNode.id, {
        projectId: currentProject.id,
        location: proposal.name,
      });
      showToast(`已把本章地点设为「${proposal.name}」`, 'success');
    } catch (err) {
      showError('设置本章地点', err);
    }
  };

  const handleEditAndAccept = () => {
    openCreateLocationModal({
      name: proposal.name,
      type: proposal.type,
      summary: proposal.summary,
      description: proposal.description,
      visualAnchorPrompt: proposal.visualAnchorPrompt,
      factions: proposal.factions || [],
      rules: proposal.rules || [],
    });
  };

  const typeLabel = LOCATION_TYPE_LABELS[proposal.type] || LOCATION_TYPE_LABELS.landmark;

  return (
    <div className="agent-proposal ui-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
          <span className="font-display text-[14px] font-semibold text-[var(--label)]">{proposal.name}</span>
          <Tag tone="world">{typeLabel}</Tag>
        </div>
        {isAccepted ? (
          <Tag tone="success" className="mt-0.5 shrink-0"><Check />已采纳</Tag>
        ) : (
          <AgentActionMenu
            label={`${proposal.name}的更多操作`}
            items={[
              ...(activeNode ? [{ label: '设为本章地点', icon: MapPin, onSelect: handleSetToCurrentChapter, disabled: isAccepting }] : []),
              { label: '丢弃提议', icon: X, onSelect: () => { setIsDismissed(true); dismissProposal(dismissKey); }, disabled: isAccepting },
            ]}
          />
        )}
      </div>
      <p className="mt-2 mb-1 select-text text-[12.5px] leading-relaxed text-[var(--label-secondary)]">{proposal.summary}</p>
      {(proposal.description || proposal.rules?.length || proposal.visualAnchorPrompt) ? (
        <ProposalDetails visualAnchorPrompt={proposal.visualAnchorPrompt}>
          {proposal.description && <p>环境：{proposal.description}</p>}
          {Boolean(proposal.rules?.length) && <p>此地规则：{proposal.rules?.join('；')}</p>}
        </ProposalDetails>
      ) : null}
      {!isAccepted && (
        <div className="mt-3 flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={handleEditAndAccept} disabled={isAccepting}>
            <Edit3 />修改后采纳
          </Button>
          <Button variant="tinted" size="sm" onClick={handleAccept} disabled={isAccepting}>
            {isAccepting ? <Loader2 className="animate-spin" /> : <Check />}
            采纳
          </Button>
        </div>
      )}
    </div>
  );
};

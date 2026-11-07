// ============================================================================
// Archilore — 创作者终审制：场景地点提议卡 (Location Proposal Card)
// 空间设定禁止静默落盘，由创作者亲自在交互卡片上审阅、设为章节地点或微调入库
// ============================================================================

import React, { useState } from 'react';
import {
  MapPin,
  Check,
  Edit3,
  Layers,
  Building,
  TreePine,
  Castle,
  Loader2,
  X,
} from 'lucide-react';
import { useLocationStore } from '../../stores/location.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { AgentActionMenu } from './AgentActionMenu';
import { ProposalDetails } from './ProposalDetails';
import { showToast } from '../../stores/toast.store';
import type { LocationProposalPayload, LocationType } from '@shared/types/index.js';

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
      showToast('采纳场景地点失败', 'error');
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
      showToast(`这一章的地点记为「${proposal.name}」`, 'success');
    } catch {
      showToast('设置章节地点失败', 'error');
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

  const typeLabelMap: Record<LocationType, { label: string; icon: typeof Castle }> = {
    landmark: { label: '地标据点', icon: Castle },
    interior: { label: '室内空间', icon: Building },
    exterior: { label: '旷野险境', icon: TreePine },
    realm: { label: '秘境位面', icon: Layers },
  };

  const typeInfo = typeLabelMap[proposal.type] || typeLabelMap.landmark;
  const TypeIcon = typeInfo.icon;

  return (
    <div className="agent-proposal rounded-xl bg-[var(--content)] p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2 pt-1">
          <TypeIcon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{proposal.name}</span>
            <span className="whitespace-nowrap text-[11px] text-zinc-500">{typeInfo.label}</span>
          </div>
        </div>
        {isAccepted ? (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap pt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
            <Check className="h-3 w-3" />已采纳
          </span>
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
      <p className="my-2 select-text text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{proposal.summary}</p>
      {(proposal.description || proposal.rules?.length || proposal.visualAnchorPrompt) ? (
        <ProposalDetails visualAnchorPrompt={proposal.visualAnchorPrompt}>
          {proposal.description && <p>感官环境：{proposal.description}</p>}
          {Boolean(proposal.rules?.length) && <p>禁忌：{proposal.rules?.join('；')}</p>}
        </ProposalDetails>
      ) : null}
      {!isAccepted && (
        <div className="mt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleEditAndAccept}
            disabled={isAccepting}
            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
          >
            <Edit3 className="h-3 w-3 shrink-0" />修改后采纳
          </button>
          <button
            type="button"
            onClick={handleAccept}
            disabled={isAccepting}
            className="btn-secondary inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs font-medium disabled:opacity-60"
          >
            {isAccepting ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <Check className="h-3 w-3 shrink-0" />}
            采纳
          </button>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Archilore — 人物提议卡 (CharacterProposalCard.tsx)
// 作者核对并采纳后才写入人物档案，不在后台静默保存
// ============================================================================

import React, { useState } from 'react';
import {
  Check,
  Edit3,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { ProposalDetails } from './ProposalDetails';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Tag } from '../ui';
import type { CharacterProposalPayload } from '@shared/types/index.js';

interface CharacterProposalCardProps {
  proposal: CharacterProposalPayload;
  /** 提议所在的伴写回复；丢弃只作用于这一条，不按名字全局屏蔽 */
  messageId: string;
  onAccepted?: (characterId: string) => void;
}

export const CharacterProposalCard: React.FC<CharacterProposalCardProps> = ({
  proposal,
  messageId,
  onAccepted,
}) => {
  const { currentProject, fetchCharacters, openCreateCharacterModal } = useProjectStore();
  const dismissKey = `${messageId}:character:${proposal.name}`;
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
      const created = await window.api.chat.acceptCharacterProposal({
        projectId: currentProject.id,
        proposal,
      });

      setIsAccepted(true);
      await fetchCharacters(currentProject.id);
      showToast(`已采纳「${proposal.name}」`, 'success');
      onAccepted?.(created.id);
    } catch (err) {
      console.error('Accept character proposal failed:', err);
      showError('采纳人物', err);
    } finally {
      setIsAccepting(false);
    }
  };

  const handleEditAndAccept = () => {
    openCreateCharacterModal({
      name: proposal.name,
      aliases: proposal.aliases || [],
      role: proposal.role,
      summary: proposal.summary,
      appearance: proposal.appearance,
      visualAnchorPrompt: proposal.visualAnchorPrompt,
      personality: proposal.personality || [],
      backstory: proposal.backstory || '',
      motivation: proposal.motivation,
      weaknesses: proposal.weaknesses || [],
      abilities: proposal.abilities || [],
      constraints: proposal.constraints || [],
    });
  };

  const roleLabelMap: Record<string, string> = {
    protagonist: '主角',
    antagonist: '反派',
    supporting: '配角',
    minor: '龙套',
  };

  return (
    <div className="agent-proposal ui-card">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-display text-[14px] font-semibold text-[var(--label)]">{proposal.name}</span>
          <Tag tone="character">{roleLabelMap[proposal.role] || '人物'}</Tag>
        </div>
        {isAccepted && (
          <Tag tone="success" className="shrink-0"><Check />已采纳</Tag>
        )}
      </div>
      <p className="mt-2 mb-1 select-text text-[12.5px] leading-relaxed text-[var(--label-secondary)]">{proposal.summary}</p>
      {(proposal.appearance || proposal.aliases?.length || proposal.personality?.length || proposal.visualAnchorPrompt) ? (
        <ProposalDetails visualAnchorPrompt={proposal.visualAnchorPrompt}>
          {Boolean(proposal.aliases?.length) && <p>别名：{proposal.aliases?.join('、')}</p>}
          {proposal.appearance && <p>外貌：{proposal.appearance}</p>}
          {Boolean(proposal.personality?.length) && <p>性格：{proposal.personality?.join('、')}</p>}
        </ProposalDetails>
      ) : null}
      {!isAccepted && (
        <div className="mt-3 flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setIsDismissed(true); dismissProposal(dismissKey); }}
            disabled={isAccepting}
          >
            丢弃
          </Button>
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

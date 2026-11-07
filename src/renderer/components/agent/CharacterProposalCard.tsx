// ============================================================================
// Archilore — 创作者终审制：角色提议卡 (Character Proposal Card)
// 实体禁止静默落盘，必须由创作者在交互卡片上亲自核对并确认采纳
// ============================================================================

import React, { useState } from 'react';
import {
  User,
  Check,
  Edit3,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { ProposalDetails } from './ProposalDetails';
import { showToast } from '../../stores/toast.store';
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
      showToast('采纳角色失败', 'error');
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
    <div className="agent-proposal rounded-xl bg-[var(--content)] p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <User className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{proposal.name}</span>
            <span className="whitespace-nowrap text-[11px] text-zinc-500">{roleLabelMap[proposal.role] || '角色'}</span>
          </div>
        </div>
        {isAccepted ? (
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-emerald-600 dark:text-emerald-400">
            <Check className="h-3 w-3" />已采纳
          </span>
        ) : (
          <button
            type="button"
            onClick={() => { setIsDismissed(true); dismissProposal(dismissKey); }}
            disabled={isAccepting}
            className="shrink-0 whitespace-nowrap text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-40"
          >
            丢弃
          </button>
        )}
      </div>
      <p className="my-2 select-text text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">{proposal.summary}</p>
      {(proposal.appearance || proposal.aliases?.length || proposal.personality?.length || proposal.visualAnchorPrompt) ? (
        <ProposalDetails visualAnchorPrompt={proposal.visualAnchorPrompt}>
          {Boolean(proposal.aliases?.length) && <p>别名：{proposal.aliases?.join('、')}</p>}
          {proposal.appearance && <p>外貌：{proposal.appearance}</p>}
          {Boolean(proposal.personality?.length) && <p>性格：{proposal.personality?.join('、')}</p>}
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

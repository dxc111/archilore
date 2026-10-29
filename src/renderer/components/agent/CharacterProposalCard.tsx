// ============================================================================
// Archilore — 创作者终审制：角色提议卡 (Character Proposal Card)
// 实体禁止静默落盘，必须由创作者在交互卡片上亲自核对并确认采纳
// ============================================================================

import React, { useState } from 'react';
import {
  User,
  Sparkles,
  Check,
  Edit3,
  Copy,
  Shield,
  Loader2,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import type { CharacterProposalPayload } from '@shared/types/index.js';

interface CharacterProposalCardProps {
  proposal: CharacterProposalPayload;
  onAccepted?: (characterId: string) => void;
}

export const CharacterProposalCard: React.FC<CharacterProposalCardProps> = ({
  proposal,
  onAccepted,
}) => {
  const { currentProject, fetchCharacters, openCreateCharacterModal } = useProjectStore();
  const dismissKey = `character:${proposal.name}`;
  const dismissed = useAgentStore((state) => state.dismissedProposalKeys.includes(dismissKey));
  const dismissProposal = useAgentStore((state) => state.dismissProposal);
  const [isAccepted, setIsAccepted] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  if (isDismissed || dismissed) return null;

  const handleAccept = async () => {
    if (!currentProject) return;
    setIsAccepting(true);
    try {
      const created = await window.api.chat.acceptCharacterProposal({
        projectId: currentProject.id,
        proposal,
        workspaceId: currentProject.workspaceId,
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

  const handleCopyPrompt = () => {
    if (!proposal.visualAnchorPrompt) return;
    navigator.clipboard.writeText(proposal.visualAnchorPrompt);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
    showToast('已复制外观描述', 'success');
  };

  const roleLabelMap: Record<string, string> = {
    protagonist: '主角',
    antagonist: '反派',
    supporting: '配角',
    minor: '龙套',
  };

  return (
    <div
      className={`my-2 p-3.5 rounded-xl border transition-all ${
        isAccepted
          ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/50'
          : 'bg-white dark:bg-zinc-850 border-purple-200/90 dark:border-purple-800/60 shadow-sm'
      }`}
    >
      {/* 卡片头部 */}
      <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-300 flex items-center justify-center font-bold">
            <User className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100">
                {proposal.name}
              </span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 font-semibold">
                {roleLabelMap[proposal.role] || '角色'}
              </span>
            </div>
            {proposal.aliases && proposal.aliases.length > 0 && (
              <span className="text-[10px] text-zinc-400">
                别名: {proposal.aliases.join('、')}
              </span>
            )}
          </div>
        </div>

        {isAccepted ? (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full">
            <Check className="w-3 h-3" />
            <span>已采纳</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              setIsDismissed(true);
              dismissProposal(dismissKey);
            }}
            className="text-[11px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
          >
            丢弃
          </button>
        )}
      </div>

      {/* 核心信息 */}
      <div className="py-2 space-y-1.5 text-xs">
        <p className="text-zinc-700 dark:text-zinc-300 font-medium leading-relaxed">
          {proposal.summary}
        </p>

        {proposal.appearance && (
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            <span className="text-zinc-400 font-semibold">外貌特征: </span>
            {proposal.appearance}
          </p>
        )}

        {proposal.personality && proposal.personality.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {proposal.personality.map((p, i) => (
              <span
                key={i}
                className="text-[10px] px-2 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium"
              >
                {p}
              </span>
            ))}
          </div>
        )}

        {/* 跨模态生图锚点 */}
        {proposal.visualAnchorPrompt && (
          <div className="mt-1.5 p-2 bg-purple-50/50 dark:bg-purple-950/20 rounded-lg border border-purple-200/50 dark:border-purple-800/40 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-semibold text-purple-700 dark:text-purple-300">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>外观描述</span>
              </span>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                {isCopied ? <Check className="w-2.5 h-2.5 text-emerald-500" /> : <Copy className="w-2.5 h-2.5" />}
                <span>{isCopied ? '已复制' : '复制'}</span>
              </button>
            </div>
            <div className="font-mono text-[10px] text-purple-900 dark:text-purple-200 break-words leading-tight line-clamp-2">
              {proposal.visualAnchorPrompt}
            </div>
          </div>
        )}
      </div>

      {/* 终审操作栏 */}
      {!isAccepted && (
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleEditAndAccept}
            className="px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition flex items-center gap-1 cursor-pointer font-medium"
          >
            <Edit3 className="w-3 h-3" />
            <span>修改后采纳</span>
          </button>
          <button
            type="button"
            onClick={handleAccept}
            disabled={isAccepting}
            className="px-3 py-1 text-xs text-white bg-[#5671CB] hover:bg-[#4860b8] rounded-lg shadow-2xs transition flex items-center gap-1 cursor-pointer font-medium disabled:opacity-60"
          >
            {isAccepting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
            <span>采纳</span>
          </button>
        </div>
      )}
    </div>
  );
};

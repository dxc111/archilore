// ============================================================================
// Archilore — 创作者终审制：场景地点提议卡 (Location Proposal Card)
// 空间设定禁止静默落盘，由创作者亲自在交互卡片上审阅、设为章节地点或微调入库
// ============================================================================

import React, { useState } from 'react';
import {
  MapPin,
  Sparkles,
  Check,
  Edit3,
  Copy,
  Layers,
  Building,
  TreePine,
  Castle,
  Loader2,
} from 'lucide-react';
import { useLocationStore } from '../../stores/location.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import type { LocationProposalPayload, LocationType } from '@shared/types/index.js';

interface LocationProposalCardProps {
  proposal: LocationProposalPayload;
  onAccepted?: (locationId: string) => void;
}

export const LocationProposalCard: React.FC<LocationProposalCardProps> = ({
  proposal,
  onAccepted,
}) => {
  const { currentProject } = useProjectStore();
  const { activeNode, updateNode } = useOutlineStore();
  const { fetchLocations, openCreateLocationModal } = useLocationStore();
  const dismissKey = `location:${proposal.name}`;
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
      const created = await window.api.chat.acceptLocationProposal({
        projectId: currentProject.id,
        proposal,
        workspaceId: currentProject.workspaceId,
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

  const handleCopyPrompt = () => {
    if (!proposal.visualAnchorPrompt) return;
    navigator.clipboard.writeText(proposal.visualAnchorPrompt);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
    showToast('已复制外观描述', 'success');
  };

  const typeLabelMap: Record<LocationType, { label: string; icon: any }> = {
    landmark: { label: '地标据点', icon: Castle },
    interior: { label: '室内空间', icon: Building },
    exterior: { label: '旷野险境', icon: TreePine },
    realm: { label: '秘境位面', icon: Layers },
  };

  const typeInfo = typeLabelMap[proposal.type] || typeLabelMap.landmark;
  const TypeIcon = typeInfo.icon;

  return (
    <div
      className={`my-2 p-3.5 rounded-xl border transition-all ${
        isAccepted
          ? 'bg-teal-50/50 dark:bg-teal-950/20 border-teal-200/80 dark:border-teal-800/50'
          : 'bg-white dark:bg-zinc-850 border-teal-200/90 dark:border-teal-800/60 shadow-sm'
      }`}
    >
      {/* 卡片头部 */}
      <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-teal-100 dark:bg-teal-950 text-teal-600 dark:text-teal-300 flex items-center justify-center font-bold">
            <TypeIcon className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100">
                {proposal.name}
              </span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300 font-semibold">
                {typeInfo.label}
              </span>
            </div>
          </div>
        </div>

        {isAccepted ? (
          <span className="flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 bg-teal-100/70 dark:bg-teal-950/60 px-2 py-0.5 rounded-full">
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

        {proposal.description && (
          <p className="text-[11px] text-zinc-500 leading-relaxed line-clamp-3">
            <span className="text-zinc-400 font-semibold">感官环境: </span>
            {proposal.description}
          </p>
        )}

        {proposal.rules && proposal.rules.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {proposal.rules.map((r, i) => (
              <span
                key={i}
                className="text-[10px] px-2 py-0.2 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/50 dark:border-amber-800/40 font-medium"
              >
                禁忌: {r}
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
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div>
            {activeNode && (
              <button
                type="button"
                onClick={handleSetToCurrentChapter}
                className="text-xs text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                title="只改这一章的地点，不写入地点档案"
              >
                <MapPin className="w-3 h-3" />
                <span>设为本章</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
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
              className="px-3 py-1 text-xs text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-2xs transition flex items-center gap-1 cursor-pointer font-medium disabled:opacity-60"
            >
              {isAccepting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
              <span>采纳</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

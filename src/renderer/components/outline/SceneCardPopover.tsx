// ============================================================================
// Archilore — 场景卡：这一场谁的视角、要推进什么、阻力、结果、地点与时间
// 伴写续写时会按场景卡推进；点击外部关闭。
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardList } from 'lucide-react';
import { useOutlineStore } from '../../stores/outline.store';
import { useProjectStore } from '../../stores/project.store';
import { useLocationStore } from '../../stores/location.store';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';
import { Tooltip } from '../common/Tooltip';
import { showToast } from '../../stores/toast.store';
import type { OutlineNode } from '@shared/types/index.js';

interface Draft {
  synopsis: string;
  povCharacterId: string;
  goal: string;
  conflict: string;
  outcome: string;
  location: string;
  timeline: string;
  targetWords: string;
}

const fromNode = (node: OutlineNode): Draft => ({
  synopsis: node.synopsis ?? '',
  povCharacterId: node.povCharacterId ?? '',
  goal: node.goal ?? '',
  conflict: node.conflict ?? '',
  outcome: node.outcome ?? '',
  location: node.location ?? '',
  timeline: node.timeline ?? '',
  targetWords: node.targetWords ? String(node.targetWords) : '',
});

const field = 'w-full rounded-md bg-[var(--fill-secondary)] px-2 py-1.5 text-[12px] text-[var(--label)]';

export const SceneCardPopover: React.FC = () => {
  const activeNode = useOutlineStore((s) => s.activeNode);
  const updateNode = useOutlineStore((s) => s.updateNode);
  const characters = useProjectStore((s) => s.characters);
  const locations = useLocationStore((s) => s.locations);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useDialog(open, () => setOpen(false), triggerRef);
  const style = useAnchoredPopup(open, containerRef, panelRef, { width: 340 });

  useEffect(() => {
    if (open && activeNode) setDraft(fromNode(activeNode));
  }, [open, activeNode]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (containerRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open, panelRef]);

  if (!activeNode || activeNode.level === 'volume' || activeNode.level === 'part') return null;
  const filled = [activeNode.goal, activeNode.conflict, activeNode.outcome, activeNode.povCharacterId].filter(Boolean).length;

  const save = async () => {
    if (!draft) return;
    try {
      await updateNode(activeNode.id, {
        synopsis: draft.synopsis,
        povCharacterId: draft.povCharacterId || null,
        goal: draft.goal,
        conflict: draft.conflict,
        outcome: draft.outcome,
        location: draft.location,
        timeline: draft.timeline,
        targetWords: Number.parseInt(draft.targetWords, 10) || 0,
      });
      setOpen(false);
    } catch (error: unknown) {
      showToast(`场景卡没有保存：${String(error)}`, 'error');
    }
  };

  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setDraft((d) => (d ? { ...d, [key]: e.target.value } : d));

  return (
    <div className="relative inline-block" ref={containerRef}>
      <Tooltip content="这一场的视角、目标、阻力和结果；伴写续写时会照着推进" side="bottom">
        <button
          ref={triggerRef}
          type="button"
          aria-label="场景卡"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={`btn-secondary h-7 px-2.5 text-[13px] flex items-center gap-1.5 ${open ? 'bg-[var(--fill-secondary)]' : ''}`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>场景卡</span>
          {filled > 0 && <span className="text-[11px] text-[var(--label-tertiary)] tabular-nums">{filled}/4</span>}
        </button>
      </Tooltip>
      {open && draft &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="场景卡"
            tabIndex={-1}
            style={{ ...style, visibility: typeof style.top === 'number' ? 'visible' : 'hidden' }}
            className="popover-panel max-h-[calc(100vh-32px)] overflow-y-auto p-4 space-y-2.5 text-[12px] text-[var(--label)]"
          >
            <p className="font-semibold text-[13px]">{activeNode.title}</p>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--label-secondary)]">梗概</span>
              <textarea rows={2} value={draft.synopsis} onChange={set('synopsis')} className={field} />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--label-secondary)]">视角人物</span>
              <select value={draft.povCharacterId} onChange={set('povCharacterId')} className={field}>
                <option value="">按本书人称</option>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--label-secondary)]">这一场要推进</span>
              <input value={draft.goal} onChange={set('goal')} placeholder="如：林霜拿到账本" className={field} />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--label-secondary)]">阻力</span>
              <input value={draft.conflict} onChange={set('conflict')} placeholder="如：沈默不肯交出钥匙" className={field} />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--label-secondary)]">结果</span>
              <input value={draft.outcome} onChange={set('outcome')} placeholder="如：拿到了，但欠下人情" className={field} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--label-secondary)]">地点</span>
                <select value={draft.location} onChange={set('location')} className={field}>
                  <option value="">未定</option>
                  {draft.location && !locations.some((l) => l.id === draft.location || l.name === draft.location) && (
                    <option value={draft.location}>{draft.location}</option>
                  )}
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--label-secondary)]">故事内时间</span>
                <input value={draft.timeline} onChange={set('timeline')} placeholder="如：第三夜" className={field} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--label-secondary)]">目标字数</span>
              <input inputMode="numeric" value={draft.targetWords} onChange={set('targetWords')} placeholder="如：3000" className={field} />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary h-7 px-3 text-[12px]">取消</button>
              <button type="button" onClick={() => void save()} className="btn-primary h-7 px-3 text-[12px]">保存</button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

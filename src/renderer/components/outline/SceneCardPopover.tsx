// ============================================================================
// Archilore — 场景卡：这一场谁的视角、要推进什么、阻力、结果、地点与时间
// 伴写续写时会按场景卡推进；点击外部关闭。
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, ChevronDown, ChevronRight, ClipboardList, Users } from 'lucide-react';
import { useOutlineStore } from '../../stores/outline.store';
import { useProjectStore } from '../../stores/project.store';
import { useLocationStore } from '../../stores/location.store';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';
import { Tooltip } from '../common/Tooltip';
import { showError, showToast } from '../../stores/toast.store';
import { Button } from '../ui';
import type { OutlineNode, RollingSummary } from '@shared/types/index.js';

interface Draft {
  synopsis: string;
  povCharacterId: string;
  characterIds: string[];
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
  characterIds: node.characterIds ?? [],
  goal: node.goal ?? '',
  conflict: node.conflict ?? '',
  outcome: node.outcome ?? '',
  location: node.location ?? '',
  timeline: node.timeline ?? '',
  targetWords: node.targetWords ? String(node.targetWords) : '',
});

const field = 'ui-input ui-input--sm';
const select = 'ui-select ui-select--sm';
const textarea = 'ui-textarea min-h-0 py-1.5 text-[12px]';
const labelClass = 'ui-field gap-1.5';
const labelText = 'text-[12px] font-medium text-[var(--label-secondary)]';

export const SceneCardPopover: React.FC = () => {
  const activeNode = useOutlineStore((s) => s.activeNode);
  const updateNode = useOutlineStore((s) => s.updateNode);
  const currentProject = useProjectStore((s) => s.currentProject);
  const characters = useProjectStore((s) => s.characters);
  const locations = useLocationStore((s) => s.locations);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryRow, setSummaryRow] = useState<RollingSummary | null>(null);
  const [summaryDraft, setSummaryDraft] = useState('');
  const [savingSummary, setSavingSummary] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useDialog(open, () => setOpen(false), triggerRef);
  const style = useAnchoredPopup(open, containerRef, panelRef, { width: 360 });

  useEffect(() => {
    if (open && activeNode) {
      setDraft(fromNode(activeNode));
      setSummaryOpen(false);
      if (currentProject) {
        void window.api.memory
          .listSummaries(currentProject.id)
          .then((list) => {
            const match = list.find((item) => item.nodeId === activeNode.id) ?? null;
            setSummaryRow(match);
            setSummaryDraft(match?.summary ?? '');
          })
          .catch(() => {
            setSummaryRow(null);
            setSummaryDraft('');
          });
      }
    }
  }, [open, activeNode, currentProject?.id]);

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
        characterIds: draft.characterIds,
        goal: draft.goal,
        conflict: draft.conflict,
        outcome: draft.outcome,
        location: draft.location,
        timeline: draft.timeline,
        targetWords: Number.parseInt(draft.targetWords, 10) || 0,
      });
      setOpen(false);
    } catch (error: unknown) {
      showError('保存场景卡', error);
    }
  };

  const toggleCharacter = (charId: string) => {
    setDraft((d) => {
      if (!d) return d;
      const exists = d.characterIds.includes(charId);
      return {
        ...d,
        characterIds: exists
          ? d.characterIds.filter((id) => id !== charId)
          : [...d.characterIds, charId],
      };
    });
  };

  const saveSummary = async () => {
    if (!currentProject || !summaryDraft.trim()) return;
    setSavingSummary(true);
    try {
      await window.api.memory.saveAuthorSummary(
        currentProject.id,
        activeNode.id,
        summaryDraft.trim()
      );
      const list = await window.api.memory.listSummaries(currentProject.id);
      const updated = list.find((item) => item.nodeId === activeNode.id) ?? null;
      setSummaryRow(updated);
      if (updated) setSummaryDraft(updated.summary);
      showToast('本章前情摘要已保存，后续整理不会覆盖你的版本', 'success');
    } catch (error: unknown) {
      showError('保存前情摘要', error);
    } finally {
      setSavingSummary(false);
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
          className={`btn-ghost h-7 px-2.5 text-[13px] flex items-center gap-1.5 ${open ? 'is-open' : ''}`}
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
            className="ui-popover popover-panel max-h-[calc(100vh-32px)] overflow-y-auto space-y-3 text-[12px]"
          >
            <p className="font-display text-[14px] font-semibold text-[var(--label)]">{activeNode.title}</p>
            <label className={labelClass}>
              <span className={labelText}>梗概</span>
              <textarea rows={2} value={draft.synopsis} onChange={set('synopsis')} className={textarea} />
            </label>
            <label className={labelClass}>
              <span className={labelText}>视角人物</span>
              <select value={draft.povCharacterId} onChange={set('povCharacterId')} className={select}>
                <option value="">按本书人称</option>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {characters.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className={`${labelText} flex items-center gap-1`}>
                    <Users className="w-3 h-3 text-[var(--label-tertiary)]" />
                    <span>在场人物</span>
                  </span>
                  {draft.characterIds.length > 0 && (
                    <span className="text-[11px] text-[var(--label-tertiary)] tabular-nums">
                      已选 {draft.characterIds.length} 人
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto py-0.5">
                  {characters.map((c) => {
                    const selected = draft.characterIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCharacter(c.id)}
                        className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] transition cursor-pointer ${
                          selected
                            ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                            : 'bg-[var(--fill-tertiary)] text-[var(--label-secondary)] hover:text-[var(--label)]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <label className={labelClass}>
              <span className={labelText}>这一场要推进</span>
              <input value={draft.goal} onChange={set('goal')} placeholder="如：林霜拿到账本" className={field} />
            </label>
            <label className={labelClass}>
              <span className={labelText}>阻力</span>
              <input value={draft.conflict} onChange={set('conflict')} placeholder="如：沈默不肯交出钥匙" className={field} />
            </label>
            <label className={labelClass}>
              <span className={labelText}>结果</span>
              <input value={draft.outcome} onChange={set('outcome')} placeholder="如：拿到了，但欠下人情" className={field} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className={labelClass}>
                <span className={labelText}>地点</span>
                <select value={draft.location} onChange={set('location')} className={select}>
                  <option value="">未定</option>
                  {draft.location && !locations.some((l) => l.id === draft.location || l.name === draft.location) && (
                    <option value={draft.location}>{draft.location}</option>
                  )}
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                <span className={labelText}>故事内时间</span>
                <input value={draft.timeline} onChange={set('timeline')} placeholder="如：第三夜" className={field} />
              </label>
            </div>
            <label className={labelClass}>
              <span className={labelText}>目标字数</span>
              <input inputMode="numeric" value={draft.targetWords} onChange={set('targetWords')} placeholder="如：3000" className={field} />
            </label>

            <div className="border-t border-[var(--separator)] pt-2.5 space-y-2">
              <button
                type="button"
                onClick={() => setSummaryOpen(!summaryOpen)}
                className="flex w-full items-center justify-between text-[12px] font-medium text-[var(--label-secondary)] hover:text-[var(--label)] cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  {summaryOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  <BookOpen className="w-3.5 h-3.5 text-[var(--label-tertiary)]" />
                  <span>前情摘要</span>
                  {summaryRow?.source === 'author' && (
                    <span className="rounded-sm bg-[var(--accent-soft)] px-1.5 text-[10px] text-accent-ink">
                      作者已定
                    </span>
                  )}
                  {summaryRow?.stale && (
                    <span className="rounded-sm bg-[var(--warning-soft)] px-1.5 text-[10px] text-[var(--warning)]">
                      正文有改动
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-[var(--label-tertiary)]">
                  {summaryRow ? (summaryOpen ? '收起' : '查看或改写') : '尚未整理'}
                </span>
              </button>
              {summaryOpen && (
                <div className="space-y-2 rounded-md bg-[var(--fill-quaternary)] p-2.5">
                  <p className="text-[11px] text-[var(--label-tertiary)] leading-relaxed">
                    后续章节伴写会读这里作为前情。作者手动保存后，自动整理不会覆盖。
                  </p>
                  <textarea
                    aria-label="本章详细前情摘要"
                    rows={3}
                    value={summaryDraft}
                    onChange={(e) => setSummaryDraft(e.target.value)}
                    placeholder="写下这一章的关键转折、信息变动或悬念…"
                    className={textarea}
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="tinted"
                      size="sm"
                      disabled={savingSummary || !summaryDraft.trim()}
                      onClick={() => void saveSummary()}
                    >
                      {savingSummary ? '正在保存…' : '保存前情摘要'}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>取消</Button>
              <Button variant="primary" size="sm" onClick={() => void save()}>保存</Button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

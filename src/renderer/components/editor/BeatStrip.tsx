import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  GitCompare,
  Plus,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { usePlanStore } from '../../stores/plan.store';
import { useUIStore } from '../../stores/ui.store';
import type { Beat, BeatStatus, OutlineNode } from '../../../shared/types/outline';

const NEXT_STATUS: Record<BeatStatus, BeatStatus> = {
  todo: 'drafted',
  drafted: 'done',
  done: 'todo',
  dropped: 'todo',
};

const STATUS_TEXT: Record<BeatStatus, string> = {
  todo: '待写',
  drafted: '草稿',
  done: '已完成',
  dropped: '舍弃',
};

function flattenChapters(roots: OutlineNode[]): OutlineNode[] {
  const out: OutlineNode[] = [];
  const walk = (nodes: OutlineNode[]) => {
    for (const n of nodes) {
      if (n.level !== 'volume' && n.level !== 'part') out.push(n);
      if (n.children?.length) walk(n.children);
    }
  };
  walk(roots);
  return out;
}

export const BeatStrip: React.FC = () => {
  const currentProject = useProjectStore((s) => s.currentProject);
  const { roots, activeNode, updateNode } = useOutlineStore();
  const {
    beatsByNode,
    draftsByNode,
    activeBeatId,
    setActiveBeatId,
    fetchBeats,
    createBeat,
    updateBeat,
    fetchDrafts,
    confirmAllDrafts,
  } = usePlanStore();
  const openAgentWithTab = useUIStore((s) => s.openAgentWithTab);

  const [expanded, setExpanded] = useState(false);
  const [newBeatText, setNewBeatText] = useState('');
  const [handoffDraft, setHandoffDraft] = useState('');

  useEffect(() => {
    if (!currentProject || !activeNode || activeNode.level === 'volume' || activeNode.level === 'part') {
      return;
    }
    setHandoffDraft(activeNode.handoffNote ?? '');
    void fetchBeats(currentProject.id, activeNode.id);
    void fetchDrafts(currentProject.id, activeNode.id);
  }, [currentProject?.id, activeNode?.id, activeNode?.handoffNote, fetchBeats, fetchDrafts]);

  const prevChapter = useMemo(() => {
    if (!activeNode) return null;
    const chapters = flattenChapters(roots);
    const idx = chapters.findIndex((c) => c.id === activeNode.id);
    return idx > 0 ? chapters[idx - 1] : null;
  }, [roots, activeNode?.id]);

  if (!currentProject || !activeNode || activeNode.level === 'volume' || activeNode.level === 'part') {
    return null;
  }

  const beats = beatsByNode[activeNode.id] ?? [];
  const pendingDrafts = (draftsByNode[activeNode.id] ?? []).filter((d) => d.state !== 'confirmed');
  const doneCount = beats.filter((b) => b.status === 'done').length;
  const prevHandoff = prevChapter?.handoffNote?.trim() ?? '';

  const openJob = (mode: 'draft' | 'reconcile' | 'read', prompt: string, beatId?: string | null) => {
    if (beatId !== undefined) setActiveBeatId(beatId);
    openAgentWithTab('chat');
    window.dispatchEvent(
      new CustomEvent('archilore:open-agent-job', {
        detail: { mode, prompt, nodeId: activeNode.id },
      })
    );
  };

  const handleDraftBeat = (beat: Beat) => {
    const wordsHint = beat.targetWords > 0 ? `（约 ${beat.targetWords} 字）` : '';
    openJob('draft', `请按这一条节拍起草正文${wordsHint}：\n${beat.text}`, beat.id);
  };

  const handleAddBeat = async () => {
    if (!newBeatText.trim()) return;
    try {
      await createBeat(currentProject.id, activeNode.id, newBeatText);
      setNewBeatText('');
    } catch (err) {
      toast.error(`添加节拍失败：${String(err)}`);
    }
  };

  const handleSaveHandoff = async () => {
    const trimmed = handoffDraft.trim();
    if (trimmed === (activeNode.handoffNote ?? '').trim()) return;
    try {
      await updateNode(activeNode.id, {
        projectId: currentProject.id,
        handoffNote: trimmed,
      });
      toast.success('已保存收工留言');
    } catch (err) {
      toast.error(`保存收工留言失败：${String(err)}`);
    }
  };

  return (
    <section className="mb-6 rounded-xl bg-[var(--surface)]/55 border border-[var(--separator)]/80 px-3.5 py-2 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 text-[var(--label-secondary)] hover:text-[var(--label)] cursor-pointer"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          <span className="font-medium text-[var(--label)]">开工简报与节拍</span>
          {beats.length > 0 && (
            <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
              {doneCount}/{beats.length} 拍
            </span>
          )}
          {prevHandoff && !expanded && (
            <span className="text-[11px] text-[var(--label-secondary)] truncate max-w-[260px]">
              · 上章留言：{prevHandoff}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2">
          {pendingDrafts.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 px-2.5 py-0.5 text-[11px]">
              <span>有 {pendingDrafts.length} 段 AI 草稿待确认</span>
              <button
                type="button"
                onClick={() => {
                  void confirmAllDrafts(currentProject.id, activeNode.id);
                  toast.success('已确认本章所有 AI 草稿');
                }}
                className="inline-flex items-center gap-0.5 font-medium underline cursor-pointer"
              >
                <Check className="w-3 h-3" />
                全部确认
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() =>
              openJob(
                'reconcile',
                `请把「${activeNode.title}」的已写正文和当前章纲、节拍、线索做一次对照，只列出写偏了、漏掉的节拍或后续需要跟着调的地方。`
              )
            }
            className="text-[11px] text-[var(--label-secondary)] hover:text-[var(--label)] inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--fill-tertiary)] cursor-pointer"
          >
            <GitCompare className="w-3 h-3" />
            对照
          </button>
          <button
            type="button"
            onClick={() =>
              openJob(
                'read',
                `请站在普通读者的角度试读「${activeNode.title}」，说说开头有没有抓人、哪里拖沓或出戏、章尾悬念够不够。`
              )
            }
            className="text-[11px] text-[var(--label-secondary)] hover:text-[var(--label)] inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[var(--fill-tertiary)] cursor-pointer"
          >
            <BookOpenCheck className="w-3 h-3" />
            试读
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-3 border-t border-[var(--separator)]/70 space-y-3">
          {/* 开工简报 */}
          {(prevHandoff || activeNode.synopsis || activeNode.ending) && (
            <div className="rounded-lg bg-[var(--content)] p-2.5 space-y-1 text-[11.5px] leading-relaxed">
              {prevHandoff && (
                <p className="text-[var(--label)]">
                  <span className="text-[var(--label-tertiary)]">上章收工留言：</span>
                  {prevHandoff}
                </p>
              )}
              {activeNode.synopsis && (
                <p className="text-[var(--label-secondary)]">
                  <span className="text-[var(--label-tertiary)]">本章章纲：</span>
                  {activeNode.synopsis}
                </p>
              )}
              {activeNode.ending && (
                <p className="text-[var(--label-secondary)]">
                  <span className="text-[var(--label-tertiary)]">章尾悬念：</span>
                  {activeNode.ending}
                </p>
              )}
            </div>
          )}

          {/* 节拍清单 */}
          <div className="space-y-1.5">
            {beats.map((beat) => (
              <div
                key={beat.id}
                className={`flex items-start gap-2 rounded-lg px-2.5 py-1.5 bg-[var(--content)] border ${
                  activeBeatId === beat.id ? 'border-accent/40' : 'border-transparent'
                }`}
              >
                <button
                  type="button"
                  title="切换状态"
                  onClick={() =>
                    void updateBeat(currentProject.id, activeNode.id, beat.id, {
                      status: NEXT_STATUS[beat.status] ?? 'todo',
                    })
                  }
                  className="mt-0.5 text-[var(--label-secondary)] hover:text-accent shrink-0 cursor-pointer"
                >
                  {beat.status === 'done' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Circle className="w-3.5 h-3.5" />
                  )}
                </button>
                <span
                  className={`flex-1 leading-relaxed ${
                    beat.status === 'done' || beat.status === 'dropped'
                      ? 'line-through text-[var(--label-tertiary)]'
                      : 'text-[var(--label)]'
                  }`}
                >
                  {beat.text}
                  <span className="ml-1.5 text-[10px] text-[var(--label-tertiary)]">
                    [{STATUS_TEXT[beat.status] ?? '待写'}]
                  </span>
                </span>
                {beat.status !== 'done' && (
                  <button
                    type="button"
                    onClick={() => handleDraftBeat(beat)}
                    className="btn-tinted px-2 py-0.5 text-[11px] inline-flex items-center gap-1 shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    起草
                  </button>
                )}
              </div>
            ))}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newBeatText}
                onChange={(e) => setNewBeatText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddBeat();
                  }
                }}
                placeholder="补一条节拍（回车保存）…"
                className="flex-1 rounded-lg bg-[var(--content)] border border-dashed border-[var(--separator)] px-2.5 py-1 text-xs text-[var(--label)] placeholder:text-[var(--label-tertiary)] focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => void handleAddBeat()}
                className="btn-ghost px-2 py-1 text-[11px] inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                添加
              </button>
            </div>
          </div>

          {/* 收工留言 */}
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[11px] text-[var(--label-tertiary)] shrink-0">收工留言</span>
            <input
              type="text"
              value={handoffDraft}
              onChange={(e) => setHandoffDraft(e.target.value)}
              onBlur={() => void handleSaveHandoff()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveHandoff();
                }
              }}
              placeholder="写完今天这一章，给下次开工的自己留一句提醒……"
              className="flex-1 rounded-lg bg-[var(--content)] border border-[var(--separator)] px-2.5 py-1 text-xs text-[var(--label)] placeholder:text-[var(--label-tertiary)] focus:outline-none focus:border-accent"
            />
          </div>
        </div>
      )}
    </section>
  );
};

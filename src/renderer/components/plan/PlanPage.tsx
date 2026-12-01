import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardPaste,
  FileEdit,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { usePlanStore } from '../../stores/plan.store';
import { useUIStore } from '../../stores/ui.store';
import type { Beat, BeatStatus, OutlineNode } from '../../../shared/types/outline';
import { PasteOutlineModal } from './PasteOutlineModal';

const BEAT_STATUS_META: Record<BeatStatus, { label: string; next: BeatStatus }> = {
  todo: { label: '待写', next: 'drafted' },
  drafted: { label: '已有草稿', next: 'done' },
  done: { label: '已完成', next: 'todo' },
  dropped: { label: '已舍弃', next: 'todo' },
};

function flattenNodes(roots: OutlineNode[]): OutlineNode[] {
  const out: OutlineNode[] = [];
  const walk = (nodes: OutlineNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (node.children?.length) walk(node.children);
    }
  };
  walk(roots);
  return out;
}

export const PlanPage: React.FC = () => {
  const { currentProject, openProject } = useProjectStore();
  const { roots, loadOutline, updateNode, setActiveNodeId, activeNodeId } = useOutlineStore();
  const {
    beatsByNode,
    fetchProjectBeats,
    createBeat,
    updateBeat,
    deleteBeat,
    reorderBeats,
    setCenterView,
  } = usePlanStore();
  const { openAgentWithTab } = useUIStore();

  const [premiseDraft, setPremiseDraft] = useState('');
  const [premiseDirty, setPremiseDirty] = useState(false);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [newBeatTextByNode, setNewBeatTextByNode] = useState<Record<string, string>>({});
  const [editingSynopses, setEditingSynopses] = useState<Record<string, string>>({});
  const [editingEndings, setEditingEndings] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!currentProject) return;
    setPremiseDraft(currentProject.premise ?? '');
    setPremiseDirty(false);
    void fetchProjectBeats(currentProject.id);
  }, [currentProject?.id, currentProject?.premise, fetchProjectBeats]);

  const nodes = useMemo(() => flattenNodes(roots), [roots]);

  if (!currentProject) return null;

  const handleSavePremise = async () => {
    try {
      await window.api.plan.setPremise(currentProject.id, premiseDraft, 'author');
      await openProject(currentProject.id);
      setPremiseDirty(false);
      toast.success('已保存全书总纲');
    } catch (err) {
      toast.error(`保存总纲失败：${String(err)}`);
    }
  };

  const handleSaveNodeField = async (
    node: OutlineNode,
    patch: { synopsis?: string; ending?: string }
  ) => {
    try {
      await updateNode(node.id, {
        projectId: currentProject.id,
        ...patch,
      });
      toast.success(`已保存「${node.title}」`);
    } catch (err) {
      toast.error(`保存失败：${String(err)}`);
    }
  };

  const handleAddBeat = async (nodeId: string) => {
    const text = (newBeatTextByNode[nodeId] ?? '').trim();
    if (!text) return;
    try {
      await createBeat(currentProject.id, nodeId, text);
      setNewBeatTextByNode((prev) => ({ ...prev, [nodeId]: '' }));
    } catch (err) {
      toast.error(`添加节拍失败：${String(err)}`);
    }
  };

  const handleMoveBeat = async (nodeId: string, beats: Beat[], idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= beats.length) return;
    const ids = beats.map((b) => b.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(target, 0, moved);
    await reorderBeats(currentProject.id, nodeId, ids);
  };

  const handleAskExpand = (prompt: string, nodeId?: string) => {
    if (nodeId) setActiveNodeId(nodeId);
    openAgentWithTab('chat');
    window.dispatchEvent(
      new CustomEvent('archilore:open-agent-job', {
        detail: { mode: 'expand', prompt, nodeId },
      })
    );
  };

  const handleOpenInEditor = (nodeId: string) => {
    setActiveNodeId(nodeId);
    setCenterView('editor');
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[var(--content)]">
      <div className="max-w-3xl mx-auto px-8 py-8 space-y-8">
        {/* 页眉 */}
        <header className="flex items-start justify-between gap-4 border-b border-[var(--separator)] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[var(--label)]">
              {currentProject.name} · 大纲与节拍
            </h1>
            <p className="text-xs text-[var(--label-secondary)] mt-1">
              四层结构：全书总纲 → 分卷梗概 → 章节梗概与章尾悬念 → 章内节拍。作者改过的文字标为「作者」，AI 起草的标为「AI 草案」。
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsPasteOpen(true)}
              className="btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              贴入大纲
            </button>
            <button
              type="button"
              onClick={() => setCenterView('editor')}
              className="btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5" />
              回到正文
            </button>
          </div>
        </header>

        {/* 第一层：全书总纲 */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-semibold text-[var(--label)]">
                全书总纲
              </h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--surface)] text-[var(--label-secondary)]">
                {currentProject.premiseOrigin === 'ai' ? 'AI 草案' : '作者'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleAskExpand('请根据全书总纲，往下展开分卷大纲和关键章节提议。')
                }
                className="btn-tinted px-2.5 py-1 text-xs flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI 往下展开分卷
              </button>
              {premiseDirty && (
                <button
                  type="button"
                  onClick={handleSavePremise}
                  className="btn-primary px-3 py-1 text-xs"
                >
                  保存总纲
                </button>
              )}
            </div>
          </div>
          <textarea
            value={premiseDraft}
            onChange={(e) => {
              setPremiseDraft(e.target.value);
              setPremiseDirty(true);
            }}
            onBlur={() => {
              if (premiseDirty) void handleSavePremise();
            }}
            rows={4}
            placeholder="写下故事的核心前提、主线走向、主角执念和大结局设想……（不会被截断）"
            className="w-full rounded-xl bg-[var(--surface)] border border-[var(--separator)] px-4 py-3 text-sm leading-relaxed text-[var(--label)] focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </section>

        {/* 第二、三、四层：卷 / 章 / 节拍 */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[var(--label)]">
              卷章与节拍
            </h2>
            <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
              共 {nodes.length} 个节点
            </span>
          </div>

          {nodes.length === 0 ? (
            <div className="rounded-xl bg-[var(--surface)] p-8 text-center space-y-3">
              <p className="text-sm text-[var(--label-secondary)]">
                还没有分卷或章节。你可以贴入已有大纲，或者先写好总纲让 AI 往下展开。
              </p>
              <button
                type="button"
                onClick={() => setIsPasteOpen(true)}
                className="btn-primary px-4 py-2 text-xs"
              >
                贴入大纲
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {nodes.map((node) => {
                const isVolume = node.level === 'volume' || node.level === 'part';
                const beats = beatsByNode[node.id] ?? [];
                const synopsisVal =
                  editingSynopses[node.id] !== undefined ? editingSynopses[node.id] : node.synopsis;
                const endingVal =
                  editingEndings[node.id] !== undefined
                    ? editingEndings[node.id]
                    : node.ending ?? '';

                return (
                  <article
                    key={node.id}
                    className={`rounded-xl border transition-colors ${
                      activeNodeId === node.id
                        ? 'border-accent/40 bg-[var(--surface)]/70'
                        : 'border-[var(--separator)] bg-[var(--surface)]/40'
                    } ${isVolume ? 'p-4' : 'ml-4 p-4'}`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--content)] text-[var(--label-tertiary)]">
                          {isVolume ? '分卷' : '章节'}
                        </span>
                        <h3 className="font-display text-sm font-semibold text-[var(--label)] truncate">
                          {node.title}
                        </h3>
                        <span className="text-[11px] text-[var(--label-tertiary)]">
                          {node.synopsisOrigin === 'ai' ? 'AI 草案' : '作者'}
                        </span>
                        {!isVolume && node.wordCount > 0 && (
                          <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
                            {node.wordCount} 字
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleAskExpand(
                              isVolume
                                ? `请根据「${node.title}」的卷纲，往下展开这一卷的章节梗概。`
                                : `请根据「${node.title}」的章纲，拆出 4 到 6 条可直接起草的章内节拍。`,
                              node.id
                            )
                          }
                          className="btn-tinted px-2.5 py-1 text-[11px] flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          {isVolume ? '展开章节' : '拆节拍'}
                        </button>
                        {!isVolume && (
                          <button
                            type="button"
                            onClick={() => handleOpenInEditor(node.id)}
                            className="btn-ghost px-2.5 py-1 text-[11px] flex items-center gap-1"
                          >
                            <FileEdit className="w-3 h-3" />
                            去写正文
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      value={synopsisVal}
                      onChange={(e) =>
                        setEditingSynopses((prev) => ({ ...prev, [node.id]: e.target.value }))
                      }
                      onBlur={() => {
                        if (editingSynopses[node.id] !== undefined && editingSynopses[node.id] !== node.synopsis) {
                          void handleSaveNodeField(node, { synopsis: editingSynopses[node.id] });
                        }
                      }}
                      rows={2}
                      placeholder={isVolume ? '写下这一卷的主线、转折和结局……' : '写下这一章发生的事……'}
                      className="w-full rounded-lg bg-[var(--content)] border border-[var(--separator)] px-3 py-2 text-xs leading-relaxed text-[var(--label)] focus:outline-none focus:ring-2 focus:ring-accent/30"
                    />

                    {!isVolume && (
                      <div className="mt-2.5 space-y-2.5">
                        <input
                          type="text"
                          value={endingVal}
                          onChange={(e) =>
                            setEditingEndings((prev) => ({ ...prev, [node.id]: e.target.value }))
                          }
                          onBlur={() => {
                            if (
                              editingEndings[node.id] !== undefined &&
                              editingEndings[node.id] !== (node.ending ?? '')
                            ) {
                              void handleSaveNodeField(node, { ending: editingEndings[node.id] });
                            }
                          }}
                          placeholder="章尾悬念（可选）：这一章结尾留下什么扣子？"
                          className="w-full rounded-lg bg-[var(--content)] border border-[var(--separator)] px-3 py-1.5 text-xs text-[var(--label)] placeholder:text-[var(--label-tertiary)] focus:outline-none focus:ring-2 focus:ring-accent/30"
                        />

                        {/* 节拍列表 */}
                        <div className="space-y-1.5 pt-1">
                          {beats.map((beat, bi) => {
                            const statusMeta = BEAT_STATUS_META[beat.status] ?? BEAT_STATUS_META.todo;
                            return (
                              <div
                                key={beat.id}
                                className="flex items-start gap-2 rounded-lg bg-[var(--content)] px-3 py-2 border border-[var(--separator)]/70 text-xs"
                              >
                                <button
                                  type="button"
                                  title={`当前状态：${statusMeta.label}，点击切换`}
                                  onClick={() =>
                                    void updateBeat(currentProject.id, node.id, beat.id, {
                                      status: statusMeta.next,
                                    })
                                  }
                                  className="mt-0.5 text-[var(--label-secondary)] hover:text-accent shrink-0"
                                >
                                  {beat.status === 'done' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Circle className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <div className="flex-1 min-w-0">
                                  <span
                                    className={
                                      beat.status === 'done' || beat.status === 'dropped'
                                        ? 'line-through text-[var(--label-tertiary)]'
                                        : 'text-[var(--label)]'
                                    }
                                  >
                                    {beat.text}
                                  </span>
                                  <span className="ml-2 text-[10px] text-[var(--label-tertiary)]">
                                    {statusMeta.label}
                                    {beat.origin === 'ai' ? ' · AI草案' : ''}
                                  </span>
                                </div>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={bi === 0}
                                    onClick={() => void handleMoveBeat(node.id, beats, bi, -1)}
                                    aria-label="上移节拍"
                                    className="p-1 text-[var(--label-tertiary)] hover:text-[var(--label)] disabled:opacity-30"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={bi === beats.length - 1}
                                    onClick={() => void handleMoveBeat(node.id, beats, bi, 1)}
                                    aria-label="下移节拍"
                                    className="p-1 text-[var(--label-tertiary)] hover:text-[var(--label)] disabled:opacity-30"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void deleteBeat(currentProject.id, node.id, beat.id)
                                    }
                                    aria-label="删除节拍"
                                    className="p-1 text-[var(--label-tertiary)] hover:text-red-500"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={newBeatTextByNode[node.id] ?? ''}
                              onChange={(e) =>
                                setNewBeatTextByNode((prev) => ({
                                  ...prev,
                                  [node.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleAddBeat(node.id);
                                }
                              }}
                              placeholder="添加一条章内节拍（回车保存）…"
                              className="flex-1 rounded-lg bg-[var(--content)] border border-dashed border-[var(--separator)] px-3 py-1.5 text-xs text-[var(--label)] placeholder:text-[var(--label-tertiary)] focus:outline-none focus:border-accent"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddBeat(node.id)}
                              className="btn-ghost px-2.5 py-1.5 text-xs flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              加节拍
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <PasteOutlineModal
        isOpen={isPasteOpen}
        projectId={currentProject.id}
        onClose={() => setIsPasteOpen(false)}
        onApplied={async () => {
          await openProject(currentProject.id);
          await loadOutline(currentProject.id);
          await fetchProjectBeats(currentProject.id);
        }}
      />
    </div>
  );
};

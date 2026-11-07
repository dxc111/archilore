// ============================================================================
// Archilore — 设定条目：势力、物品、术语、力量体系与其他设定
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { BookMarked, Plus, Trash2 } from 'lucide-react';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { showToast } from '../../stores/toast.store';
import {
  CONTEXT_MODE_LABELS,
  LORE_ENTRY_KIND_LABELS,
  type ContextMode,
  type LoreEntry,
  type LoreEntryInput,
  type LoreEntryKind,
} from '@shared/types/index.js';

const KINDS = Object.keys(LORE_ENTRY_KIND_LABELS) as LoreEntryKind[];
const MODES = Object.keys(CONTEXT_MODE_LABELS) as ContextMode[];

const emptyDraft = (): LoreEntryInput => ({ kind: 'faction', name: '', aliases: [], summary: '', body: '', contextMode: 'auto' });

interface EntryFormProps {
  draft: LoreEntryInput;
  onChange: (next: LoreEntryInput) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
}

const EntryForm: React.FC<EntryFormProps> = ({ draft, onChange, onSave, onCancel, saving }) => (
  <div className="rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3 space-y-2">
    <div className="flex gap-2">
      <select
        aria-label="类别"
        value={draft.kind}
        onChange={(e) => onChange({ ...draft, kind: e.target.value as LoreEntryKind })}
        className="h-8 rounded-md bg-white dark:bg-zinc-800 px-2 text-xs text-zinc-700 dark:text-zinc-200"
      >
        {KINDS.map((k) => <option key={k} value={k}>{LORE_ENTRY_KIND_LABELS[k]}</option>)}
      </select>
      <input
        aria-label="名字"
        value={draft.name ?? ''}
        onChange={(e) => onChange({ ...draft, name: e.target.value })}
        placeholder="名字，如：青灯会"
        className="h-8 flex-1 min-w-0 rounded-md bg-white dark:bg-zinc-800 px-2 text-xs text-zinc-800 dark:text-zinc-100"
      />
    </div>
    <input
      aria-label="别名"
      value={(draft.aliases ?? []).join('、')}
      onChange={(e) => onChange({ ...draft, aliases: e.target.value.split(/[、,，]/).map((a) => a.trim()).filter(Boolean) })}
      placeholder="别名，用顿号隔开（可不填）"
      className="h-8 w-full rounded-md bg-white dark:bg-zinc-800 px-2 text-xs text-zinc-800 dark:text-zinc-100"
    />
    <input
      aria-label="一句话"
      value={draft.summary ?? ''}
      onChange={(e) => onChange({ ...draft, summary: e.target.value })}
      placeholder="一句话：伴写首先看到的就是这句"
      className="h-8 w-full rounded-md bg-white dark:bg-zinc-800 px-2 text-xs text-zinc-800 dark:text-zinc-100"
    />
    <textarea
      aria-label="详情"
      value={draft.body ?? ''}
      onChange={(e) => onChange({ ...draft, body: e.target.value })}
      placeholder="详情：等级、代价、成员、来历……"
      rows={3}
      className="w-full rounded-md bg-white dark:bg-zinc-800 px-2 py-1.5 text-xs text-zinc-800 dark:text-zinc-100 resize-y"
    />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-1.5 text-[11px] text-zinc-500 whitespace-nowrap">
        AI 带入
        <select
          aria-label="AI 带入"
          value={draft.contextMode ?? 'auto'}
          onChange={(e) => onChange({ ...draft, contextMode: e.target.value as ContextMode })}
          className="h-7 rounded-md bg-white dark:bg-zinc-800 px-1.5 text-[11px] text-zinc-700 dark:text-zinc-200"
        >
          {MODES.map((m) => <option key={m} value={m}>{CONTEXT_MODE_LABELS[m]}</option>)}
        </select>
      </label>
      <div className="flex gap-2 ml-auto shrink-0">
        <button type="button" onClick={onCancel} className="h-8 px-3 whitespace-nowrap rounded-md text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800">取消</button>
        <button type="button" onClick={onSave} disabled={saving || !draft.name?.trim()} className="btn-primary h-8 px-3 whitespace-nowrap text-xs disabled:opacity-50">保存</button>
      </div>
    </div>
  </div>
);

export const LoreEntriesTab: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [entries, setEntries] = useState<LoreEntry[]>([]);
  const [draft, setDraft] = useState<LoreEntryInput | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setEntries(await window.api.entries.list(projectId));
    } catch (error: unknown) {
      showToast(`设定条目读取失败：${String(error)}`, 'error');
    }
  }, [projectId]);

  useEffect(() => { void reload(); }, [reload]);

  const save = async () => {
    if (!draft?.name?.trim()) return;
    setSaving(true);
    try {
      if (draft.id) await window.api.entries.update(draft);
      else await window.api.entries.create({ ...draft, projectId });
      setDraft(null);
      await reload();
    } catch (error: unknown) {
      showToast(`保存失败：${String(error)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setDeleting(null);
    try {
      await window.api.entries.delete(id);
      await reload();
    } catch (error: unknown) {
      showToast(`删除失败：${String(error)}`, 'error');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      <div className="flex justify-between items-center">
        <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold flex items-center gap-1.5">
          设定条目
          <span className="text-[10px] px-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-mono">{entries.length}</span>
        </span>
        {!draft && (
          <button type="button" onClick={() => setDraft(emptyDraft())} className="btn-primary h-8 px-3 text-xs flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />新条目
          </button>
        )}
      </div>
      {draft && !draft.id && <EntryForm draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} saving={saving} />}
      {entries.length === 0 && !draft && (
        <div className="p-6 text-center text-zinc-400 space-y-2">
          <BookMarked className="w-8 h-8 mx-auto opacity-60" />
          <p className="text-[11px] text-zinc-500 leading-relaxed">势力、物品、术语和力量体系记在这里。正文或请求里提到名字时，伴写会带上它。</p>
        </div>
      )}
      {KINDS.map((kind) => {
        const group = entries.filter((e) => e.kind === kind);
        if (group.length === 0) return null;
        return (
          <section key={kind} className="space-y-1.5">
            <h3 className="text-[11px] font-semibold text-zinc-400">{LORE_ENTRY_KIND_LABELS[kind]}</h3>
            {group.map((entry) =>
              draft?.id === entry.id ? (
                <EntryForm key={entry.id} draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} saving={saving} />
              ) : (
                <div key={entry.id} className="group relative rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-900/60">
                  <button type="button" onClick={() => setDraft({ ...entry })} className="w-full text-left">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{entry.name}</span>
                      {entry.contextMode !== 'auto' && (
                        <span className="text-[10px] text-zinc-400">{CONTEXT_MODE_LABELS[entry.contextMode]}</span>
                      )}
                    </div>
                    {entry.summary && <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">{entry.summary}</p>}
                  </button>
                  <button
                    type="button"
                    aria-label={`删除${entry.name}`}
                    onClick={() => setDeleting(entry.id)}
                    className="absolute right-2 top-2 p-1 rounded text-zinc-400 opacity-0 group-hover:opacity-100 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <ConfirmPopover
                    isOpen={deleting === entry.id}
                    onClose={() => setDeleting(null)}
                    onConfirm={() => void remove(entry.id)}
                    title="删除这条设定？"
                    description={`「${entry.name}」和它的状态记录会一起删除。`}
                  />
                </div>
              )
            )}
          </section>
        );
      })}
    </div>
  );
};

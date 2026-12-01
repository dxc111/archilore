// ============================================================================
// Archilore — 设定条目：势力、物品、术语、力量体系与其他设定
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { BookMarked, Plus, Trash2 } from 'lucide-react';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { LoreStateTimeline } from '../common/LoreStateTimeline';
import { showError } from '../../stores/toast.store';
import { Button, IconButton, SectionTitle } from '../ui';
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
  projectId: string;
  draft: LoreEntryInput;
  onChange: (next: LoreEntryInput) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
}

const EntryForm: React.FC<EntryFormProps> = ({ projectId, draft, onChange, onSave, onCancel, saving }) => (
  <div className="ui-card ui-card--flat space-y-2">
    <div className="flex gap-2">
      <select
        aria-label="类别"
        value={draft.kind}
        onChange={(e) => onChange({ ...draft, kind: e.target.value as LoreEntryKind })}
        className="ui-select ui-select--sm w-auto shrink-0"
      >
        {KINDS.map((k) => <option key={k} value={k}>{LORE_ENTRY_KIND_LABELS[k]}</option>)}
      </select>
      <input
        aria-label="名字"
        value={draft.name ?? ''}
        onChange={(e) => onChange({ ...draft, name: e.target.value })}
        placeholder="名字，如：青灯会"
        className="ui-input ui-input--sm flex-1"
      />
    </div>
    <input
      aria-label="别名"
      value={(draft.aliases ?? []).join('、')}
      onChange={(e) => onChange({ ...draft, aliases: e.target.value.split(/[、,，]/).map((a) => a.trim()).filter(Boolean) })}
      placeholder="别名，用顿号隔开（可不填）"
      className="ui-input ui-input--sm"
    />
    <input
      aria-label="一句话"
      value={draft.summary ?? ''}
      onChange={(e) => onChange({ ...draft, summary: e.target.value })}
      placeholder="一句话：伴写首先看到的就是这句"
      className="ui-input ui-input--sm"
    />
    <textarea
      aria-label="详情"
      value={draft.body ?? ''}
      onChange={(e) => onChange({ ...draft, body: e.target.value })}
      placeholder="详情：等级、代价、成员、来历……"
      rows={3}
      className="ui-textarea min-h-0 text-xs"
    />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-xs text-[var(--label-secondary)] whitespace-nowrap">
        AI 带入
        <select
          aria-label="AI 带入"
          value={draft.contextMode ?? 'auto'}
          onChange={(e) => onChange({ ...draft, contextMode: e.target.value as ContextMode })}
          className="ui-select ui-select--sm w-auto"
        >
          {MODES.map((m) => <option key={m} value={m}>{CONTEXT_MODE_LABELS[m]}</option>)}
        </select>
      </label>
      <div className="flex gap-2 ml-auto shrink-0">
        <Button variant="ghost" size="sm" onClick={onCancel}>取消</Button>
        <Button variant="primary" size="sm" onClick={onSave} disabled={saving || !draft.name?.trim()}>保存</Button>
      </div>
    </div>
    {draft.id && (
      <LoreStateTimeline
        projectId={projectId}
        subjectKind="entry"
        subjectId={draft.id}
        compact
      />
    )}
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
      showError('读取设定条目', error);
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
      showError('保存设定条目', error);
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
      showError('删除设定条目', error);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      <div className="flex justify-between items-center gap-3">
        <SectionTitle as="h2" className="min-w-0 flex-1" aside={<span className="tabular-nums">{entries.length}</span>}>
          设定条目
        </SectionTitle>
        {!draft && (
          <Button variant="primary" size="sm" onClick={() => setDraft(emptyDraft())}>
            <Plus />添加条目
          </Button>
        )}
      </div>
      {draft && !draft.id && <EntryForm projectId={projectId} draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} saving={saving} />}
      {entries.length === 0 && !draft && (
        <div className="ui-empty">
          <span className="ui-empty-mark" aria-hidden="true"><BookMarked /></span>
          <p className="ui-empty-desc mt-0">势力、物品、术语和力量体系记在这里。正文或请求里提到名字时，伴写会带上它。</p>
        </div>
      )}
      {KINDS.map((kind) => {
        const group = entries.filter((e) => e.kind === kind);
        if (group.length === 0) return null;
        return (
          <section key={kind} className="space-y-1.5">
            <h3 className="ui-eyebrow px-3 pt-1">{LORE_ENTRY_KIND_LABELS[kind]}</h3>
            {group.map((entry) =>
              draft?.id === entry.id ? (
                <EntryForm key={entry.id} projectId={projectId} draft={draft} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} saving={saving} />
              ) : (
                <div key={entry.id} className="group relative rounded-md px-3 py-2 hover:bg-[var(--fill-quaternary)]">
                  <button type="button" onClick={() => setDraft({ ...entry })} className="w-full pr-7 text-left">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-[var(--label)]">{entry.name}</span>
                      {entry.contextMode !== 'auto' && (
                        <span className="text-[11px] text-[var(--label-tertiary)]">{CONTEXT_MODE_LABELS[entry.contextMode]}</span>
                      )}
                    </div>
                    {entry.summary && <p className="text-xs leading-relaxed text-[var(--label-secondary)] mt-0.5 line-clamp-2">{entry.summary}</p>}
                  </button>
                  <IconButton
                    label={`删除${entry.name}`}
                    size="sm"
                    tone="danger"
                    onClick={() => setDeleting(entry.id)}
                    className="absolute right-1.5 top-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 />
                  </IconButton>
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

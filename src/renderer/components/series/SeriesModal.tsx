// ============================================================================
// Archilore — 系列管理 (SeriesModal)
// 系列是可选的：同一系列的书共用人物、地点、规则和文风，人称按书保存。
// 单本书不属于任何系列。这里建立系列、增减书目、解散系列，以及把整个作品库导出为文件夹。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { FolderOpen, FolderSync, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Project, Series } from '@shared/types/index.js';
import { useSeriesStore } from '../../stores/series.store';
import { useProjectStore } from '../../stores/project.store';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { Button, Dialog, Field, SectionTitle } from '../ui';

export const SeriesModal: React.FC = () => {
  const {
    series,
    isSeriesModalOpen,
    focusSeriesId,
    setIsSeriesModalOpen,
    createSeries,
    updateSeries,
    deleteSeries,
    setProjectSeries,
    getVaultPath,
    setVaultPath,
    revealVault,
    syncVault,
  } = useSeriesStore();
  const { projects, currentProject } = useProjectStore();
  const close = () => setIsSeriesModalOpen(false);

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBooks, setNewBooks] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [confirmDissolveId, setConfirmDissolveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vaultPath, setVaultPathState] = useState('');

  const standalone = useMemo(() => projects.filter((p) => !p.seriesId), [projects]);
  const membersOf = (id: string): Project[] => projects.filter((p) => p.seriesId === id);

  useEffect(() => {
    if (!isSeriesModalOpen) return;
    setConfirmDissolveId(null);
    setEditingId(null);
    getVaultPath().then(setVaultPathState).catch(() => setVaultPathState(''));
    // 从“建立系列”入口进来且当前书是单本时，直接带上这本书。
    if (focusSeriesId === null && currentProject && !currentProject.seriesId && series.length === 0) {
      setIsCreating(true);
      setNewBooks([currentProject.id]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSeriesModalOpen]);

  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await task();
    } catch {
      // 失败原因已在 store 中提示
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    void run(async () => {
      await createSeries(newName, { projectIds: newBooks });
      setNewName('');
      setNewBooks([]);
      setIsCreating(false);
    });
  };

  const startEdit = (item: Series) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditDescription(item.description || '');
  };

  const handleSaveEdit = (event: React.FormEvent, id: string) => {
    event.preventDefault();
    if (!editName.trim()) return;
    void run(async () => {
      await updateSeries(id, { name: editName.trim(), description: editDescription.trim() });
      setEditingId(null);
    });
  };

  const ordered = useMemo(() => {
    if (!focusSeriesId) return series;
    return [...series].sort((a, b) => (a.id === focusSeriesId ? -1 : b.id === focusSeriesId ? 1 : 0));
  }, [series, focusSeriesId]);

  return (
    <Dialog
      open={isSeriesModalOpen}
      onClose={close}
      title="系列"
      description="同一系列的书共用人物、地点、规则和文风，人称按书保存。"
      padded={false}
    >
      <div className="ui-dialog-body space-y-3">
        {series.length === 0 && !isCreating && (
          <p className="rounded-lg bg-[var(--fill-quaternary)] p-4 text-[13px] leading-relaxed text-[var(--label-secondary)]">
            还没有系列。写第二本共用同一套世界的书时，再建立系列。
          </p>
        )}

        {ordered.map((item) => {
          const members = membersOf(item.id);
          const isEditing = editingId === item.id;
          return (
            <section
              key={item.id}
              aria-label={`系列 ${item.name}`}
              className="ui-card ui-card--flat"
            >
              {isEditing ? (
                <form onSubmit={(event) => handleSaveEdit(event, item.id)} className="space-y-4">
                  <Field label="系列名称" htmlFor={`series-name-${item.id}`}>
                    <input
                      id={`series-name-${item.id}`}
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      className="ui-input"
                      autoFocus
                    />
                  </Field>
                  <Field label="简介" htmlFor={`series-desc-${item.id}`} optional="（可空）">
                    <textarea
                      id={`series-desc-${item.id}`}
                      value={editDescription}
                      onChange={(event) => setEditDescription(event.target.value)}
                      rows={2}
                      className="ui-textarea resize-none !min-h-0"
                    />
                  </Field>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      取消
                    </Button>
                    <Button type="submit" size="sm" variant="secondary" disabled={busy || !editName.trim()}>
                      保存
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 pt-1">
                    <h3 className="truncate font-display text-[15px] font-semibold text-[var(--label)]">{item.name}</h3>
                    {item.description && (
                      <p className="mt-1 text-xs leading-relaxed text-[var(--label-secondary)]">{item.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(item)}>
                      <Pencil />
                      编辑
                    </Button>
                    <div className="relative">
                      <Button
                        size="sm"
                        variant="ghost"
                        active={confirmDissolveId === item.id}
                        aria-expanded={confirmDissolveId === item.id}
                        onClick={() => setConfirmDissolveId(confirmDissolveId === item.id ? null : item.id)}
                      >
                        <Trash2 />
                        解散
                      </Button>
                      <ConfirmPopover
                        isOpen={confirmDissolveId === item.id}
                        onClose={() => setConfirmDissolveId(null)}
                        onConfirm={() => {
                          setConfirmDissolveId(null);
                          void run(() => deleteSeries(item.id));
                        }}
                        title={`解散系列《${item.name}》？`}
                        description="书都会留下，变成单本书，各自保留现在的文风。共享的设定改回只给创建它的那本书用。"
                        confirmText="解散"
                      />
                    </div>
                  </div>
                </div>
              )}

              <ul className="mt-3 space-y-0.5">
                {members.length === 0 && (
                  <li className="text-xs text-[var(--label-tertiary)]">这个系列里还没有书。</li>
                )}
                {members.map((book) => (
                  <li key={book.id} className="flex items-center justify-between gap-2 text-[13px] text-[var(--label)]">
                    <span className="min-w-0 truncate">《{book.name}》</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void run(() => setProjectSeries(book.id, null))}
                    >
                      移出
                    </Button>
                  </li>
                ))}
              </ul>

              {standalone.length > 0 && (
                <div className="mt-3">
                  <label className="sr-only" htmlFor={`series-add-${item.id}`}>
                    把单本书加入《{item.name}》
                  </label>
                  <select
                    id={`series-add-${item.id}`}
                    value=""
                    disabled={busy}
                    onChange={(event) => {
                      const id = event.target.value;
                      if (id) void run(() => setProjectSeries(id, item.id));
                    }}
                    className="ui-select ui-select--sm"
                  >
                    <option value="">把一本书加入这个系列…</option>
                    {standalone.map((book) => (
                      <option key={book.id} value={book.id}>
                        《{book.name}》
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>
          );
        })}

        {isCreating ? (
          <form onSubmit={handleCreate} className="ui-card ui-card--flat space-y-5">
            <Field label="系列名称" htmlFor="series-new-name">
              <input
                id="series-new-name"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="如：雾港三部曲"
                autoComplete="off"
                autoFocus
                className="ui-input"
              />
            </Field>
            {standalone.length > 0 && (
              <fieldset className="ui-field">
                <legend className="ui-label mb-2">
                  放进这个系列的书<small>（可稍后添加）</small>
                </legend>
                <div className="space-y-2">
                  {standalone.map((book) => (
                    <label key={book.id} className="ui-check">
                      <input
                        type="checkbox"
                        checked={newBooks.includes(book.id)}
                        onChange={(event) =>
                          setNewBooks((prev) =>
                            event.target.checked ? [...prev, book.id] : prev.filter((id) => id !== book.id)
                          )
                        }
                      />
                      《{book.name}》
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <p className="ui-hint">
              加入后，这些书改用系列的文风，人称不变。新建的设定可以选择“系列里的书都能用”。
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIsCreating(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={busy || !newName.trim()}>
                建立系列
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="secondary" onClick={() => setIsCreating(true)}>
            <Plus />
            新建系列
          </Button>
        )}
      </div>

      <section className="shrink-0 space-y-3 px-8 pb-7 pt-2">
        <SectionTitle as="h3">导出为文件夹</SectionTitle>
        <p className="text-xs leading-relaxed text-[var(--label-secondary)]">
          把全部书稿、人物和规则写成普通文件，系列各占一个文件夹。只在点击导出时写入。
        </p>
        <p className="truncate rounded-md bg-[var(--fill-quaternary)] px-3 py-2 font-mono text-[11px] text-[var(--label-secondary)]" title={vaultPath}>
          {vaultPath || '正在读取位置…'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void run(async () => {
                const chosen = await setVaultPath();
                if (chosen) setVaultPathState(chosen);
              })
            }
          >
            更换位置
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void run(revealVault)}>
            <FolderOpen />
            打开文件夹
          </Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(syncVault)}>
            <FolderSync />
            导出
          </Button>
        </div>
      </section>
    </Dialog>
  );
};

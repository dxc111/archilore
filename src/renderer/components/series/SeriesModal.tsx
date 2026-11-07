// ============================================================================
// Archilore — 系列管理 (SeriesModal)
// 系列是可选的：同一系列的书共用人物、地点、规则和文风，人称按书保存。
// 单本书不属于任何系列。这里建立系列、增减书目、解散系列，以及把整个作品库导出为文件夹。
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, FolderOpen, FolderSync, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Project, Series } from '@shared/types/index.js';
import { useSeriesStore } from '../../stores/series.store';
import { useProjectStore } from '../../stores/project.store';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { useDialog } from '../common/useDialog';

const quietButton =
  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-[var(--label-secondary)] hover:bg-zinc-100 hover:text-[var(--label)] dark:hover:bg-zinc-800';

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
  const dialogRef = useDialog(isSeriesModalOpen, close);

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
    <AnimatePresence>
      {isSeriesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="absolute inset-0 bg-black/40"
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="series-title"
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="studio-dialog relative flex max-h-[calc(100dvh-32px)] w-full max-w-xl flex-col shadow-xl outline-none"
          >
            <div className="flex items-start justify-between gap-4 px-7 pt-7">
              <div>
                <h2 id="series-title" className="text-[20px] font-semibold">
                  系列
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--label-secondary)]">
                  同一系列的书共用人物、地点、规则和文风，每本书的人称单独保存。只写一本书时不需要系列。
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={close}
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex-1 space-y-4 overflow-y-auto px-7 pb-2">
              {series.length === 0 && !isCreating && (
                <p className="rounded-xl bg-zinc-50 p-4 text-[13px] text-[var(--label-secondary)] dark:bg-zinc-800/40">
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
                    className="rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/40"
                  >
                    {isEditing ? (
                      <form onSubmit={(event) => handleSaveEdit(event, item.id)} className="space-y-2">
                        <label className="block text-[12px] font-medium" htmlFor={`series-name-${item.id}`}>
                          系列名称
                        </label>
                        <input
                          id={`series-name-${item.id}`}
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          className="studio-input"
                          autoFocus
                        />
                        <label className="block text-[12px] font-medium" htmlFor={`series-desc-${item.id}`}>
                          简介 <span className="font-normal text-[var(--label-secondary)]">（可空）</span>
                        </label>
                        <textarea
                          id={`series-desc-${item.id}`}
                          value={editDescription}
                          onChange={(event) => setEditDescription(event.target.value)}
                          rows={2}
                          className="studio-input resize-none"
                        />
                        <div className="flex justify-end gap-2 pt-1">
                          <button type="button" className={quietButton} onClick={() => setEditingId(null)}>
                            取消
                          </button>
                          <button
                            type="submit"
                            disabled={busy || !editName.trim()}
                            className="btn-secondary px-3 py-1.5 text-[12px] disabled:opacity-40"
                          >
                            保存
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-[14px] font-semibold">{item.name}</h3>
                          {item.description && (
                            <p className="mt-0.5 text-[12px] text-[var(--label-secondary)]">{item.description}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button type="button" className={quietButton} onClick={() => startEdit(item)}>
                            <Pencil className="h-3 w-3" />
                            改名
                          </button>
                          <div className="relative">
                            <button
                              type="button"
                              className={quietButton}
                              aria-expanded={confirmDissolveId === item.id}
                              onClick={() => setConfirmDissolveId(confirmDissolveId === item.id ? null : item.id)}
                            >
                              <Trash2 className="h-3 w-3" />
                              解散
                            </button>
                            <ConfirmPopover
                              isOpen={confirmDissolveId === item.id}
                              onClose={() => setConfirmDissolveId(null)}
                              onConfirm={() => {
                                setConfirmDissolveId(null);
                                void run(() => deleteSeries(item.id));
                              }}
                              title={`解散系列《${item.name}》？`}
                              description="书都会留下，变成单本书并各自保留现在的文风。共享的设定留在创建它的那本书里。"
                              confirmText="解散"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <ul className="mt-3 space-y-1">
                      {members.length === 0 && (
                        <li className="text-[12px] text-[var(--label-secondary)]">这个系列里还没有书。</li>
                      )}
                      {members.map((book) => (
                        <li key={book.id} className="flex items-center justify-between gap-2 py-1 text-[13px]">
                          <span className="flex min-w-0 items-center gap-2">
                            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--label-secondary)]" />
                            <span className="truncate">《{book.name}》</span>
                          </span>
                          <button
                            type="button"
                            className={quietButton}
                            disabled={busy}
                            onClick={() => void run(() => setProjectSeries(book.id, null))}
                          >
                            移出
                          </button>
                        </li>
                      ))}
                    </ul>

                    {standalone.length > 0 && (
                      <div className="mt-2">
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
                          className="studio-input text-[13px]"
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
                <form onSubmit={handleCreate} className="space-y-3 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/40">
                  <div>
                    <label htmlFor="series-new-name" className="mb-2 block text-[13px] font-medium">
                      系列名称
                    </label>
                    <input
                      id="series-new-name"
                      value={newName}
                      onChange={(event) => setNewName(event.target.value)}
                      placeholder="如：雾港三部曲"
                      autoComplete="off"
                      autoFocus
                      className="studio-input"
                    />
                  </div>
                  {standalone.length > 0 && (
                    <fieldset>
                      <legend className="mb-2 text-[13px] font-medium">
                        放进这个系列的书 <span className="font-normal text-[var(--label-secondary)]">（可稍后添加）</span>
                      </legend>
                      <div className="space-y-1">
                        {standalone.map((book) => (
                          <label key={book.id} className="flex items-center gap-2 py-1 text-[13px]">
                            <input
                              type="checkbox"
                              className="accent-accent"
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
                  <p className="text-[12px] text-[var(--label-secondary)]">
                    加入后，这些书改用系列的文风，人称不变。新建的设定可以选择“系列里的书都能用”。
                  </p>
                  <div className="flex justify-end gap-2">
                    <button type="button" className={quietButton} onClick={() => setIsCreating(false)}>
                      取消
                    </button>
                    <button
                      type="submit"
                      disabled={busy || !newName.trim()}
                      className="btn-primary px-4 py-2 text-[13px] disabled:opacity-40"
                    >
                      建立系列
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsCreating(true)}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 text-[13px]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新建系列
                </button>
              )}
            </div>

            <div className="mt-3 px-7 pb-6 pt-4">
              <h3 className="text-[13px] font-medium">导出为文件夹</h3>
              <p className="mt-1 text-[12px] text-[var(--label-secondary)]">
                把全部书稿、人物和规则写成普通文件，系列各占一个文件夹。只在点击导出时写入。
              </p>
              <p className="mt-2 truncate rounded-md bg-zinc-50 px-2 py-1.5 font-mono text-[11px] text-[var(--label-secondary)] dark:bg-zinc-800/40" title={vaultPath}>
                {vaultPath || '正在读取位置…'}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={quietButton}
                  onClick={() =>
                    void run(async () => {
                      const chosen = await setVaultPath();
                      if (chosen) setVaultPathState(chosen);
                    })
                  }
                >
                  更换位置
                </button>
                <button type="button" className={quietButton} onClick={() => void run(revealVault)}>
                  <FolderOpen className="h-3 w-3" />
                  打开文件夹
                </button>
                <button type="button" className={quietButton} disabled={busy} onClick={() => void run(syncVault)}>
                  <FolderSync className="h-3 w-3" />
                  导出
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

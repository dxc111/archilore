import React, { useEffect, useState } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useEditorStore } from '../../stores/editor.store';
import { showToast } from '../../stores/toast.store';

interface MentionRow {
  id: string;
  name: string;
  note: string;
}

export const ChapterPendingStrip: React.FC = () => {
  const { currentProject, characters, createCharacter } = useProjectStore();
  const lastSavedAt = useEditorStore((state) => state.lastSavedAt);
  const [rows, setRows] = useState<MentionRow[]>([]);
  const [identityId, setIdentityId] = useState<string | null>(null);
  const [identity, setIdentity] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const reload = async () => {
    if (!currentProject) return;
    try {
      const list = await window.api.mention.list(currentProject.id);
      setRows(list.filter((row) => row.status === 'pending'));
    } catch {
      setRows([]);
    }
  };

  useEffect(() => {
    void reload();
  }, [currentProject?.id, characters.length, lastSavedAt]);

  // 定稿整理可能发现新称呼，整理完成后刷新
  useEffect(() => {
    if (!currentProject) return;
    const projectId = currentProject.id;
    return window.api.memory.onUpdated((event) => {
      if (event.projectId === projectId) void reload();
    });
  }, [currentProject?.id]);

  if (!currentProject) return null;
  const known = new Set(characters.map((character) => character.name));
  const visible = rows.filter((row) => !known.has(row.name));
  if (visible.length === 0) return null;

  const saveUpgrade = async (row: MentionRow) => {
    setSavingId(row.id);
    const saved = await createCharacter({
      name: row.name,
      // note 记的是在哪里发现的，不是身份，不写进人物简介
      summary: identityId === row.id ? identity.trim() : '',
      role: 'supporting',
    });
    setSavingId(null);
    if (!saved) {
      showToast('还没有写入人物档案', 'error');
      return;
    }
    await window.api.mention.dismiss(row.id);
    if (identityId === row.id) {
      setIdentityId(null);
      setIdentity('');
    }
    showToast(`「${row.name}」已进入人物档案`, 'success');
    await reload();
  };

  return (
    <div className="border-b border-zinc-200/80 dark:border-zinc-800 px-4 py-2 space-y-2 bg-zinc-50/80 dark:bg-zinc-900/40">
      {visible.map((row) => (
        <div key={row.id} className="text-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-zinc-400 mr-2">待确认</span>
              <span className="text-zinc-800 dark:text-zinc-100">{row.name}</span>
              {row.note && <span className="ml-2 text-[11px] text-zinc-400">{row.note}</span>}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={savingId === row.id}
                className="text-accent cursor-pointer disabled:opacity-50"
                onClick={() => void saveUpgrade(row)}
              >
                {savingId === row.id ? '写入中…' : '加入人物'}
              </button>
              <button
                type="button"
                className="text-zinc-400 cursor-pointer"
                onClick={() => {
                  setIdentityId(row.id);
                  setIdentity('');
                }}
              >
                补一句身份
              </button>
              <button
                type="button"
                className="text-zinc-400 cursor-pointer"
                onClick={() => {
                  void window.api.mention.dismiss(row.id).then(reload);
                }}
              >
                丢弃
              </button>
            </div>
          </div>
          {identityId === row.id && (
            <div className="mt-2 flex items-center gap-2">
              <input
                value={identity}
                onChange={(event) => setIdentity(event.target.value)}
                placeholder="身份…"
                className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700"
              />
              <button
                type="button"
                className="text-zinc-400 cursor-pointer"
                onClick={() => {
                  setIdentityId(null);
                  setIdentity('');
                }}
              >
                取消
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

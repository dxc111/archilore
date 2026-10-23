import React, { useEffect, useState } from 'react';
import { useProjectStore } from '../../stores/project.store';

interface MentionRow {
  id: string;
  name: string;
  note: string;
}

export const PendingMentions: React.FC = () => {
  const { currentProject, characters, openCreateCharacterModal } = useProjectStore();
  const [rows, setRows] = useState<MentionRow[]>([]);

  const reload = async () => {
    if (!currentProject) return;
    const list = await window.api.mention.list(currentProject.id);
    setRows(list.filter((row) => row.status === 'pending'));
  };

  useEffect(() => {
    void reload();
  }, [currentProject?.id, characters.length]);

  if (!currentProject || rows.length === 0) return null;

  const known = new Set(characters.map((character) => character.name));

  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold text-zinc-500">待确认</div>
      {rows
        .filter((row) => !known.has(row.name))
        .map((row) => (
          <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-zinc-800 dark:text-zinc-100 truncate">{row.name}</div>
              <div className="text-[10px] text-zinc-400 truncate">{row.note || '先记一行'}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                className="text-[#5671CB] cursor-pointer"
                onClick={() => openCreateCharacterModal({ name: row.name, summary: row.note })}
              >
                升级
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
        ))}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useEditorStore } from '../../stores/editor.store';
import { showError, showToast } from '../../stores/toast.store';
import { Button, Tag } from '../ui';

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
      showError('加入人物');
      return;
    }
    await window.api.mention.dismiss(row.id);
    if (identityId === row.id) {
      setIdentityId(null);
      setIdentity('');
    }
    showToast(`已把「${row.name}」加入人物`, 'success');
    await reload();
  };

  return (
    <div className="px-4 py-2 space-y-2 bg-[var(--fill-quaternary)]">
      {visible.map((row) => (
        <div key={row.id} className="text-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <Tag className="mr-2">待确认</Tag>
              <span className="text-[13px] text-[var(--label)]">{row.name}</span>
              {row.note && <span className="ml-2 text-[11px] text-[var(--label-tertiary)]">{row.note}</span>}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIdentityId(row.id);
                  setIdentity('');
                }}
              >
                补一句身份
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  void window.api.mention.dismiss(row.id).then(reload);
                }}
              >
                丢弃
              </Button>
              <Button
                variant="tinted"
                size="sm"
                disabled={savingId === row.id}
                onClick={() => void saveUpgrade(row)}
              >
                {savingId === row.id ? '正在加入…' : '加入人物'}
              </Button>
            </div>
          </div>
          {identityId === row.id && (
            <div className="mt-2 flex items-center gap-2">
              <input
                value={identity}
                onChange={(event) => setIdentity(event.target.value)}
                placeholder="如：药铺掌柜"
                className="ui-input ui-input--sm flex-1"
              />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIdentityId(null);
                  setIdentity('');
                }}
              >
                取消
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

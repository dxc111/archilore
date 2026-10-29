import React, { useState } from 'react';
import { extractOutlineDraft } from '@shared/manuscript-rules';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { showToast } from '../../stores/toast.store';

export const OutlineDraftList: React.FC<{ text: string }> = ({ text }) => {
  const items = extractOutlineDraft(text);
  const currentProject = useProjectStore((state) => state.currentProject);
  const [removed, setRemoved] = useState<string[]>([]);
  const [written, setWritten] = useState(false);
  const visible = items.filter((item) => !removed.includes(item.title));

  if (!currentProject || visible.length === 0 || written) return null;

  const writeSelected = async () => {
    const previousId = useOutlineStore.getState().activeNodeId;
    for (const item of visible) {
      const node = await window.api.outline.createNode({
        projectId: currentProject.id,
        title: item.title,
        parentId: null,
        level: 'chapter',
      });
      if (item.synopsis && node?.id) {
        await window.api.outline.updateNode({
          id: node.id,
          projectId: currentProject.id,
          synopsis: item.synopsis,
        });
      }
    }
    await useOutlineStore.getState().loadOutline(currentProject.id);
    if (previousId) {
      useOutlineStore.getState().setActiveNodeId(previousId);
    }
    setWritten(true);
    showToast('已写入这些章节', 'success');
  };

  return (
    <div className="mt-2 w-full max-w-[95%] space-y-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 px-3 py-2">
      <div className="text-[11px] text-zinc-500">这些章节还没写入大纲</div>
      {visible.map((item) => (
        <div key={item.title} className="flex items-start justify-between gap-3 text-xs text-zinc-800 dark:text-zinc-100">
          <span>
            <span>{item.title}</span>
            {item.synopsis && <span className="block text-[11px] text-zinc-400">{item.synopsis}</span>}
          </span>
          <button
            type="button"
            className="text-[11px] text-zinc-400 shrink-0 cursor-pointer"
            onClick={() => setRemoved((current) => [...current, item.title])}
          >
            去掉
          </button>
        </div>
      ))}
      <button type="button" onClick={() => void writeSelected()} className="btn-primary px-2.5 py-1 rounded-lg text-[11px] cursor-pointer">
        写入这些章节
      </button>
    </div>
  );
};

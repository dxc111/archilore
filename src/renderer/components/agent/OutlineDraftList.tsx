import React, { useState } from "react";
import { extractOutlineDraft } from "@shared/manuscript-rules";
import { useProjectStore } from "../../stores/project.store";
import { useOutlineStore } from "../../stores/outline.store";
import { showError, showToast } from "../../stores/toast.store";
import { Button } from "../ui";

export const OutlineDraftList: React.FC<{ text: string }> = ({ text }) => {
  const items = extractOutlineDraft(text);
  const currentProject = useProjectStore((state) => state.currentProject);
  const [removed, setRemoved] = useState<string[]>([]);
  const [written, setWritten] = useState(false);
  const visible = items.filter((item) => !removed.includes(item.title));

  if (!currentProject || visible.length === 0 || written) return null;

  const writeSelected = async () => {
    const previousId = useOutlineStore.getState().activeNodeId;
    try {
      for (const item of visible) {
        const node = await window.api.outline.createNode({
          projectId: currentProject.id,
          title: item.title,
          parentId: null,
          level: "chapter",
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
      showToast("已加入大纲", "success");
    } catch (err) {
      // 已写入的章节保留，刷新目录让作者看到实际结果
      await useOutlineStore
        .getState()
        .loadOutline(currentProject.id)
        .catch(() => undefined);
      showError("加入大纲", err);
    }
  };

  return (
    <div className="mt-2 w-full max-w-[95%] space-y-2 rounded-lg bg-[var(--fill-quaternary)] px-3 py-2.5">
      <div className="text-[11px] text-[var(--label-tertiary)]">
        这些章节还没加入大纲
      </div>
      {visible.map((item) => (
        <div
          key={item.title}
          className="flex items-start justify-between gap-3 text-xs text-[var(--label)]"
        >
          <span>
            <span>{item.title}</span>
            {item.synopsis && (
              <span className="block text-[11px] text-[var(--label-tertiary)]">
                {item.synopsis}
              </span>
            )}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            onClick={() => setRemoved((current) => [...current, item.title])}
          >
            去掉
          </Button>
        </div>
      ))}
      <div className="flex justify-end">
        <Button
          variant="primary"
          size="sm"
          onClick={() => void writeSelected()}
        >
          加入大纲
        </Button>
      </div>
    </div>
  );
};

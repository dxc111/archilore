import React, { useEffect, useMemo, useState } from 'react';
import { reviewChapter } from '@shared/manuscript-rules';
import { useProjectStore } from '../../stores/project.store';
import { useEditorStore } from '../../stores/editor.store';
import { useOutlineStore } from '../../stores/outline.store';
import type { PlotHook } from '@shared/types/index.js';

export const ChapterReviewList: React.FC = () => {
  const { currentProject, characters } = useProjectStore();
  const axioms = currentProject?.axioms || [];
  const blocks = useEditorStore((state) => state.blocks);
  const requestFocusSnippet = useEditorStore((state) => state.requestFocusSnippet);
  const activeNode = useOutlineStore((state) => state.activeNode);
  const [hooks, setHooks] = useState<PlotHook[]>([]);

  useEffect(() => {
    if (!currentProject) return;
    let cancelled = false;
    window.api.hook
      .list(currentProject.id)
      .then((rows) => {
        if (!cancelled) setHooks(rows);
      })
      .catch(() => {
        if (!cancelled) setHooks([]);
      });
    return () => {
      cancelled = true;
    };
  }, [currentProject?.id, activeNode?.id]);

  const text = useMemo(() => {
    return blocks
      .map((block) => (typeof block.content === 'string' ? block.content.replace(/<[^>]+>/g, ' ') : ''))
      .join('\n');
  }, [blocks]);

  const findings = useMemo(() => {
    return reviewChapter({
      text,
      characterNames: characters.map((character) => character.name),
      aliases: characters.flatMap((character) => character.aliases || []),
      axioms: axioms.map((axiom) => ({ id: axiom.id, title: axiom.title })),
      hooks: hooks.map((hook) => ({
        id: hook.id,
        title: hook.title,
        status: hook.status,
        expectedNodeId: hook.expectedNodeId,
      })),
    });
  }, [text, characters, hooks, axioms]);

  return (
    <div className="space-y-2">
      <div>
        <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">本章核对</div>
        <p className="text-[11px] text-zinc-400 mt-1">清单只供你自己改。打开它不会替换正文，也不会因为伏笔隔了几章就判失败。</p>
      </div>
      {findings.length === 0 ? (
        <p className="text-xs text-zinc-500">这一章暂时没有列出疑点。</p>
      ) : (
        findings.map((finding) => (
          <button
            key={finding.id}
            type="button"
            onClick={() => requestFocusSnippet(finding.snippet)}
            className="w-full text-left px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <div className="text-xs font-medium text-zinc-800 dark:text-zinc-100">{finding.title}</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">{finding.detail}</div>
          </button>
        ))
      )}
    </div>
  );
};

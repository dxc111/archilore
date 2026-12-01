import React, { useEffect, useMemo, useState } from 'react';
import { reviewChapter } from '@shared/manuscript-rules';
import { useProjectStore } from '../../stores/project.store';
import { useEditorStore } from '../../stores/editor.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useAgentStore } from '../../stores/agent.store';
import { showToast } from '../../stores/toast.store';
import type { PlotHook } from '@shared/types/index.js';
import { Button, Notice, SectionTitle } from '../ui';

export const ChapterReviewList: React.FC = () => {
  const { currentProject, characters } = useProjectStore();
  const axioms = currentProject?.axioms || [];
  const draftText = useEditorStore((state) => state.draftText);
  const blocks = useEditorStore((state) => state.blocks);
  const requestFocusSnippet = useEditorStore((state) => state.requestFocusSnippet);
  const activeNode = useOutlineStore((state) => state.activeNode);
  const violations = useAgentStore((state) => state.violations);
  const isAuditing = useAgentStore((state) => state.isAuditing);
  const auditError = useAgentStore((state) => state.auditError);
  const auditContent = useAgentStore((state) => state.auditContent);
  const dismissViolation = useAgentStore((state) => state.dismissViolation);
  const auditedNodeId = useAgentStore((state) => state.auditedNodeId);
  const checkedHere = Boolean(activeNode?.id) && auditedNodeId === activeNode?.id;
  const [hooks, setHooks] = useState<PlotHook[]>([]);

  useEffect(() => {
    if (!currentProject) return;
    let cancelled = false;
    window.api.thread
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
    if (draftText.trim()) return draftText;
    return blocks
      .map((block) => (typeof block.content === 'string' ? block.content.replace(/<[^>]+>/g, ' ') : ''))
      .join('\n');
  }, [draftText, blocks]);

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

  const noteName = (name: string) => {
    if (!currentProject) return;
    void window.api.mention
      .note({ projectId: currentProject.id, nodeId: activeNode?.id, name })
      .then((res) => {
        showToast(res.success ? `已把「${name}」记入待确认` : '这个称呼已经在档案里', 'info');
      });
  };

  const askModel = () => {
    if (!currentProject) return;
    const source = text.trim();
    if (!source) {
      showToast('这一章还没有正文', 'info');
      return;
    }
    void auditContent(currentProject.id, source);
  };

  return (
    <div className="space-y-2">
      <div className="mb-3">
        <SectionTitle as="h3">本章核对</SectionTitle>
        <p className="text-xs text-[var(--label-tertiary)] mt-1.5">这里只列出疑点，不会改动正文。</p>
      </div>
      {findings.length === 0 && violations.length === 0 && !isAuditing ? (
        <p className="text-[12.5px] text-[var(--label-secondary)]">
          {checkedHere ? '模型看过了，没有发现和设定冲突的地方。' : '这一章暂时没有列出疑点。'}
        </p>
      ) : (
        findings.map((finding) => (
          <div key={finding.id} className="ui-card ui-card--flat px-3 py-2.5">
            <button
              type="button"
              onClick={() => requestFocusSnippet(finding.snippet)}
              className="w-full text-left cursor-pointer"
            >
              <div className="text-[12.5px] font-medium text-[var(--label)]">{finding.title}</div>
              <div className="text-xs leading-relaxed text-[var(--label-tertiary)] mt-0.5">{finding.detail}</div>
            </button>
            {finding.kind === 'name' && finding.snippet && (
              <div className="mt-2 flex justify-end">
                <Button variant="tinted" size="sm" onClick={() => noteName(finding.snippet)}>
                  记入待确认
                </Button>
              </div>
            )}
          </div>
        ))
      )}

      {violations.map((violation, index) => (
        <div key={`${violation.type}-${index}`} className="ui-card ui-card--flat px-3 py-2.5">
          <button
            type="button"
            disabled={!violation.quote}
            onClick={() => violation.quote && requestFocusSnippet(violation.quote)}
            className="w-full text-left cursor-pointer disabled:cursor-default"
          >
            <div className="text-[12.5px] font-medium text-[var(--label)]">{violation.message}</div>
            {violation.rule && <div className="text-xs leading-relaxed text-[var(--label-secondary)] mt-0.5">对照：{violation.rule}</div>}
            {violation.quote && <div className="text-xs leading-relaxed text-[var(--label-tertiary)] mt-0.5">原句：{violation.quote}</div>}
            {violation.suggestion && <div className="text-xs leading-relaxed text-[var(--label-secondary)] mt-0.5">可以：{violation.suggestion}</div>}
          </button>
          <div className="mt-2 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => dismissViolation(index)}>
              忽略
            </Button>
          </div>
        </div>
      ))}

      {isAuditing && <p className="text-xs text-[var(--label-tertiary)]">正在看这一章…</p>}
      {auditError && <Notice tone="warning">{auditError}</Notice>}
      <Button variant="ghost" size="sm" onClick={askModel} className="-ml-2.5">
        让模型再看一遍这一章
      </Button>
    </div>
  );
};

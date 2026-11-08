// ============================================================================
// Archilore — 润色正文 (DeAiModal.tsx)
// 检出套话、段末升华与过于整齐的长句，给出修订稿对照
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  Loader2,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { useDeAiStore } from '../../stores/de-ai.store';
import { showToast } from '../../stores/toast.store';
import { useProjectStore } from '../../stores/project.store';
import { useSeriesStore } from '../../stores/series.store';
import type { DeAiPolishStyle } from '@shared/types/index.js';
import { bookPov, bookWritingStyle, povMismatchNote } from '@shared/manuscript-rules';
import { Button, Dialog, IconButton, Notice, Tag } from '../ui';

const STYLE_OPTIONS: Array<{
  id: DeAiPolishStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'show_dont_tell',
    label: '写成动作',
    desc: '把直接说出的情绪，改成人物的动作和细节。',
  },
  {
    id: 'pacing_speedup',
    label: '改成短句',
    desc: '拆开过长、过于整齐的句子，读起来更快。',
  },
  {
    id: 'pure_de_ai',
    label: '只删套话',
    desc: '删掉段末的升华和常见套话，意思不变。',
  },
];

export const DeAiModal: React.FC = () => {
  const {
    isModalOpen,
    isLinting,
    isRewriting,
    sourceText,
    selectedStyle,
    customInstruction,
    lintResult,
    rewriteResult,
    closeModal,
    setSelectedStyle,
    setCustomInstruction,
    runRewrite,
    applyAndClose,
  } = useDeAiStore();

  const currentProject = useProjectStore((state) => state.currentProject);
  const series = useSeriesStore((state) => state.series);
  const pov = bookPov(bookWritingStyle(currentProject, series).pov, undefined);
  const povNote = rewriteResult ? povMismatchNote(rewriteResult.polishedText, pov) : null;
  const [copied, setCopied] = useState(false);

  // 打开弹窗后自动触发一次快速润色
  useEffect(() => {
    if (isModalOpen && sourceText && !rewriteResult && !isRewriting) {
      runRewrite();
    }
  }, [isModalOpen, sourceText, rewriteResult, isRewriting, runRewrite]);

  if (!isModalOpen) return null;

  const handleCopyPolished = () => {
    if (!rewriteResult) return;
    navigator.clipboard.writeText(rewriteResult.polishedText);
    setCopied(true);
    showToast('已复制修订稿', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog
      open={isModalOpen}
      onClose={closeModal}
      size="xl"
      padded={false}
      className="h-[86vh] select-none overscroll-contain"
      title="润色正文"
      description="找出套话，按所选方式改写。插入前可以对照原文。"
      footerAlign="between"
      footer={<>
        <p className="ui-hint">
          放弃后原段落不变。插入后才会进入正文。
        </p>

        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={closeModal}>放弃</Button>
          <Button
            variant="primary"
            onClick={applyAndClose}
            disabled={!rewriteResult || isRewriting}
          >
            <CheckCircle2 />
            <span>插入修订</span>
          </Button>
        </div>
      </>}
    >
      {/* 检查结果与润色方式 */}
      <div className="shrink-0 space-y-4 px-8 pt-5">
        <div className="flex items-center justify-between gap-3 rounded-md bg-[var(--fill-quaternary)] px-3.5 py-2.5 text-[12.5px]">
          <span className="min-w-0 font-medium text-[var(--label-secondary)]">
            {lintResult ? lintResult.summary : '正在检查用词和句式…'}
          </span>
          {lintResult && (
            <Tag className="shrink-0 tabular-nums">套话程度 {lintResult.aiTasteScore}%</Tag>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {STYLE_OPTIONS.map((opt) => {
            const isSelected = selectedStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedStyle(opt.id);
                  runRewrite(opt.id);
                }}
                className={`ui-choice flex-col gap-1 p-3${isSelected ? ' is-selected' : ''}`}
              >
                <span className={`text-[13px] font-semibold ${isSelected ? 'text-accent-ink' : 'text-[var(--label)]'}`}>
                  {opt.label}
                </span>
                <span className="line-clamp-2 block text-[12px] leading-relaxed text-[var(--label-secondary)]">
                  {opt.desc}
                </span>
              </button>
            );
          })}
        </div>

        {/* 补充要求 */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="补充要求"
            value={customInstruction}
            onChange={(e) => setCustomInstruction(e.target.value)}
            placeholder="补充要求，可不填。如：她的语气再冷一些"
            className="ui-input flex-1"
            onKeyDown={(e) => e.key === 'Enter' && runRewrite()}
          />
          <Button
            onClick={() => runRewrite()}
            disabled={isRewriting}
          >
            <RefreshCw className={isRewriting ? 'animate-spin' : ''} />
            <span>{isRewriting ? '正在润色…' : '重新生成'}</span>
          </Button>
        </div>
      </div>

      {/* 左右对照 */}
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-6 px-8 py-6">
        {/* 左侧：原文与检出的套话 */}
        <div className="flex h-full min-h-0 flex-col overflow-hidden">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[var(--label-secondary)]">
              原文
            </span>
            <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
              {sourceText.length} 字
            </span>
          </div>

          <div className="flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[var(--fill-quaternary)] p-4 font-display text-[13px] leading-relaxed text-[var(--label-secondary)]">
            {sourceText}
          </div>

          {lintResult && lintResult.issues.length > 0 && (
            <div className="mt-3 max-h-28 space-y-1 overflow-y-auto rounded-md bg-[var(--fill-quaternary)] p-3 text-[12px]">
              {lintResult.issues.map((issue) => (
                <div key={issue.id} className="flex items-start gap-1.5">
                  <span className="shrink-0 font-semibold text-[var(--label)]">「{issue.matchedText}」</span>
                  <span className="text-[var(--label-secondary)]">{issue.explanation}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 右侧：润色结果 */}
        <div className="flex h-full min-h-0 flex-col overflow-hidden">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[var(--label-secondary)]">
              修订稿
            </span>
            <div className="flex items-center gap-1">
              <IconButton
                label="复制结果"
                size="sm"
                onClick={handleCopyPolished}
                disabled={!rewriteResult}
              >
                {copied ? <Check className="text-[var(--success)]" /> : <Copy />}
              </IconButton>
              <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
                {rewriteResult ? `${rewriteResult.polishedText.length} 字` : ''}
              </span>
            </div>
          </div>

          <div className="relative flex-1 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[var(--content)] p-4 font-display text-[13px] leading-relaxed text-[var(--label)] shadow-raised">
            {isRewriting ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[color-mix(in_srgb,var(--content)_75%,transparent)] font-ui text-[var(--label-tertiary)]">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-[12px] font-medium">正在润色…</span>
              </div>
            ) : rewriteResult ? (
              rewriteResult.polishedText
            ) : (
              <span className="font-ui text-[var(--label-tertiary)]">点「重新生成」开始润色。</span>
            )}
          </div>

          {povNote && (
            <p className="mt-3 text-[12px] text-[var(--warning-ink)]">
              {povNote}
            </p>
          )}
          {rewriteResult && rewriteResult.changesSummary.length > 0 && (
            <Notice tone="success" className="mt-3">
              <span className="mb-0.5 block font-semibold">
                改了这些地方
              </span>
              {rewriteResult.changesSummary.map((c, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[var(--label-secondary)]">
                  <span aria-hidden="true">•</span>
                  <span>{c}</span>
                </div>
              ))}
            </Notice>
          )}
        </div>
      </div>
    </Dialog>
  );
};

// ============================================================================
// Archilore — 整理前情：给还没有摘要的章节补上摘要，再汇总到卷
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { showError, showToast } from '../../stores/toast.store';
import { useOutlineStore } from '../../stores/outline.store';
import type { BackfillEstimate, BackfillProgress } from '@shared/types/index.js';
import { backfillReason } from '@shared/manuscript-rules';
import { Button } from '../ui';

export const MemoryBackfillCard: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [estimate, setEstimate] = useState<BackfillEstimate | null>(null);
  const [progress, setProgress] = useState<BackfillProgress | null>(null);

  const reload = useCallback(async () => {
    try {
      setEstimate(await window.api.memory.backfillEstimate(projectId));
    } catch {
      setEstimate(null);
    }
  }, [projectId]);

  useEffect(() => {
    void reload();
    return window.api.memory.onBackfill((event) => {
      if (event.projectId !== projectId) return;
      setProgress(event.finished ? null : event);
      if (event.finished) {
        if (event.error) showError('整理前情', event.error);
        else if (event.report?.cancelled) showToast(`已停止，整理了 ${event.report.done} 章，下次从剩下的继续`, 'info');
        else showToast('已整理好前情', 'success');
        void reload();
        void useOutlineStore.getState().loadOutline(projectId);
      }
    });
  }, [projectId, reload]);

  if (!estimate || (estimate.chapters === 0 && !estimate.running && !progress)) return null;
  const running = estimate.running || progress !== null;
  const start = async () => {
    try {
      await window.api.memory.backfillStart(projectId);
      setProgress({ projectId, done: 0, total: estimate.chapters, finished: false });
    } catch (error: unknown) {
      showError('开始整理', error);
    }
  };
  return (
    <div className="mb-3 rounded-lg bg-[var(--fill-quaternary)] p-3 space-y-2">
      <div className="flex items-center gap-1.5 font-display text-[13px] font-semibold text-[var(--label)]">
        <History className="w-3.5 h-3.5 text-[var(--label-tertiary)]" />整理前情
      </div>
      {running ? (
        <>
          <p className="text-[11px] text-[var(--label-tertiary)]">
            正在整理 {progress?.done ?? 0} / {progress?.total ?? estimate.chapters} 章{progress?.current ? `：${progress.current}` : ''}
          </p>
          <Button size="sm" onClick={() => window.api.memory.backfillCancel(projectId).catch((err: unknown) => showError('停止整理', err))}>停止</Button>
        </>
      ) : (
        <>
          <p className="text-xs text-[var(--label-secondary)] leading-relaxed">
            {backfillReason(estimate)}整理会把这些章节发给所选模型，预计用量约 {Math.ceil(estimate.estimatedTokens / 1000)}k。可以随时停止，下次接着整理。
          </p>
          <Button variant="tinted" size="sm" onClick={() => void start()}>开始整理</Button>
        </>
      )}
    </div>
  );
};

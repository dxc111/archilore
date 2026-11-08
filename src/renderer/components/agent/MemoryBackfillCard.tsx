// ============================================================================
// Archilore — 整理前情：给还没有摘要的章节补上摘要，再汇总到卷
// ============================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { showToast } from '../../stores/toast.store';
import { useOutlineStore } from '../../stores/outline.store';
import type { BackfillEstimate, BackfillProgress } from '@shared/types/index.js';
import { backfillReason } from '@shared/manuscript-rules';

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
        if (event.error) showToast(`整理前情没有完成：${event.error}`, 'error');
        else if (event.report?.cancelled) showToast(`已停止，整理了 ${event.report.done} 章，下次从剩下的继续`, 'info');
        else showToast('前情整理好了', 'success');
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
      showToast(`没有开始整理：${String(error)}`, 'error');
    }
  };
  return (
    <div className="mb-3 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
        <History className="w-3.5 h-3.5" />整理前情
      </div>
      {running ? (
        <>
          <p className="text-[11px] text-zinc-500">
            正在整理 {progress?.done ?? 0} / {progress?.total ?? estimate.chapters} 章{progress?.current ? `：${progress.current}` : ''}
          </p>
          <button type="button" onClick={() => window.api.memory.backfillCancel(projectId).catch(() => showToast('没能停止，请重试', 'error'))} className="h-7 px-3 rounded-md text-[11px] text-zinc-600 dark:text-zinc-300 bg-zinc-200/70 dark:bg-zinc-800">停止</button>
        </>
      ) : (
        <>
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            {backfillReason(estimate)}整理会把这些章节发给所选模型，约读取 {Math.ceil(estimate.estimatedTokens / 1000)}k token；可以随时停止，下次接着整理。
          </p>
          <button type="button" onClick={() => void start()} className="btn-primary h-7 px-3 text-[11px]">开始整理</button>
        </>
      )}
    </div>
  );
};

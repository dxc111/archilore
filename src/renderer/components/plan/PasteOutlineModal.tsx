import React, { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import type { ParsedPlan } from '../../../shared/types/outline';
import { toast } from 'sonner';

interface PasteOutlineModalProps {
  isOpen: boolean;
  projectId: string;
  onClose: () => void;
  onApplied: () => Promise<void> | void;
}

export const PasteOutlineModal: React.FC<PasteOutlineModalProps> = ({
  isOpen,
  projectId,
  onClose,
  onApplied,
}) => {
  const [raw, setRaw] = useState('');
  const [parsed, setParsed] = useState<ParsedPlan | null>(null);
  const [overwritePremise, setOverwritePremise] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!raw.trim()) {
      setParsed(null);
      return;
    }
    const timer = window.setTimeout(() => {
      window.api.plan
        .parseText(raw)
        .then(setParsed)
        .catch(() => setParsed(null));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [raw]);

  if (!isOpen) return null;

  const totalChapters =
    (parsed?.volumes.reduce((sum, v) => sum + v.chapters.length, 0) ?? 0) +
    (parsed?.looseChapters.length ?? 0);
  const totalBeats =
    (parsed?.volumes.reduce(
      (sum, v) => sum + v.chapters.reduce((cs, c) => cs + c.beats.length, 0),
      0
    ) ?? 0) + (parsed?.looseChapters.reduce((sum, c) => sum + c.beats.length, 0) ?? 0);

  const handleApply = async () => {
    if (!parsed) return;
    setIsApplying(true);
    try {
      const res = await window.api.plan.applyText(projectId, parsed, overwritePremise);
      toast.success(
        `已导入 ${res.volumesCreated} 卷、${res.chaptersCreated} 章、${res.beatsCreated} 条节拍`
      );
      setRaw('');
      setParsed(null);
      await onApplied();
      onClose();
    } catch (err) {
      toast.error(`导入大纲失败：${String(err)}`);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div
      className="modal-scrim fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="贴入大纲"
        className="w-full max-w-4xl max-h-[84vh] flex flex-col rounded-2xl bg-[var(--content)] border border-[var(--separator)] shadow-[var(--shadow-dialog)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--separator)]">
          <div className="flex items-center gap-2.5">
            <FileText className="w-4 h-4 text-[var(--label-secondary)]" />
            <h2 className="font-display text-lg font-semibold text-[var(--label)]">
              贴入已有大纲
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="btn-ghost p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--separator)] overflow-hidden">
          <div className="flex flex-col p-5 gap-2 overflow-hidden">
            <label className="text-xs text-[var(--label-secondary)]">
              直接粘贴纯文本或 Markdown（支持「第一卷」「第一章」「# / ##」及「- / 1.」节拍）
            </label>
            <textarea
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={`故事前提或总纲写在这里……\n\n第一卷 潮汐边境\n这一卷的主线概要\n\n第一章 断锚酒馆\n夜雨中主角与船长达成交易。\n- 走进酒馆发现桌面暗记\n- 船长开出离谱价码`}
              className="flex-1 w-full resize-none rounded-xl bg-[var(--surface)] border border-[var(--separator)] px-3.5 py-3 text-sm leading-relaxed text-[var(--label)] focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
          </div>

          <div className="flex flex-col p-5 gap-3 overflow-y-auto bg-[var(--surface)]/40">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--label-secondary)]">
                规则识别预览（不调用模型）
              </span>
              {parsed && (
                <span className="text-[11px] tabular-nums text-[var(--label-tertiary)]">
                  {parsed.volumes.length} 卷 · {totalChapters} 章 · {totalBeats} 节拍
                </span>
              )}
            </div>

            {!parsed ? (
              <div className="flex-1 flex items-center justify-center text-xs text-[var(--label-tertiary)]">
                在左侧粘贴大纲文字，这里会实时拆出总纲、分卷、章节与节拍。
              </div>
            ) : (
              <div className="space-y-3 text-xs leading-relaxed">
                {parsed.premise && (
                  <div className="rounded-xl bg-[var(--content)] p-3 border border-[var(--separator)]">
                    <div className="font-medium text-[var(--label)] mb-1">全书总纲</div>
                    <p className="text-[var(--label-secondary)] whitespace-pre-wrap">
                      {parsed.premise}
                    </p>
                  </div>
                )}

                {parsed.volumes.map((vol, vi) => (
                  <div
                    key={`${vol.title}-${vi}`}
                    className="rounded-xl bg-[var(--content)] p-3 border border-[var(--separator)] space-y-2"
                  >
                    <div className="font-semibold text-[var(--label)]">{vol.title}</div>
                    {vol.synopsis && (
                      <p className="text-[var(--label-secondary)]">{vol.synopsis}</p>
                    )}
                    {vol.chapters.map((ch, ci) => (
                      <div
                        key={`${ch.title}-${ci}`}
                        className="pl-3 border-l-2 border-[var(--separator)] space-y-1"
                      >
                        <div className="font-medium text-[var(--label)]">{ch.title}</div>
                        {ch.synopsis && (
                          <p className="text-[var(--label-secondary)]">{ch.synopsis}</p>
                        )}
                        {ch.beats.length > 0 && (
                          <ul className="list-disc pl-4 text-[var(--label-tertiary)] space-y-0.5">
                            {ch.beats.map((b, bi) => (
                              <li key={bi}>{b}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                ))}

                {parsed.looseChapters.map((ch, ci) => (
                  <div
                    key={`loose-${ch.title}-${ci}`}
                    className="rounded-xl bg-[var(--content)] p-3 border border-[var(--separator)] space-y-1"
                  >
                    <div className="font-medium text-[var(--label)]">{ch.title}</div>
                    {ch.synopsis && (
                      <p className="text-[var(--label-secondary)]">{ch.synopsis}</p>
                    )}
                    {ch.beats.length > 0 && (
                      <ul className="list-disc pl-4 text-[var(--label-tertiary)] space-y-0.5">
                        {ch.beats.map((b, bi) => (
                          <li key={bi}>{b}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--separator)] bg-[var(--content)]">
          <label className="flex items-center gap-2 text-xs text-[var(--label-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={overwritePremise}
              onChange={(e) => setOverwritePremise(e.target.checked)}
              className="rounded border-[var(--separator)]"
            />
            如书里已有总纲，也用新识别的总纲覆盖
          </label>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-ghost px-3.5 py-2 text-xs">
              取消
            </button>
            <button
              type="button"
              disabled={!parsed || isApplying}
              onClick={handleApply}
              className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
            >
              {isApplying ? '导入中…' : '导入到大纲'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

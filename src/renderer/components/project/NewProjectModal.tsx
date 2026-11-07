import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkles } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useSeriesStore } from '../../stores/series.store';
import { useDialog } from '../common/useDialog';

const fieldClass = 'studio-input';

export const NewProjectModal: React.FC = () => {
  const {
    isNewProjectModalOpen,
    isWizardOpen,
    setIsNewProjectModalOpen,
    createBlankProject,
    setIsWizardOpen,
    wizardSeed,
  } = useProjectStore();
  const series = useSeriesStore((state) => state.series);
  const [name, setName] = useState('');
  const [template, setTemplate] = useState<'novel' | 'short-story'>('novel');
  // 新书默认是单本书；已有系列时可以直接放进去
  const [targetSeriesId, setTargetSeriesId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const closeModal = () => setIsNewProjectModalOpen(false);
  const dialogRef = useDialog(isNewProjectModalOpen, closeModal);

  useEffect(() => {
    if (isNewProjectModalOpen) {
      setCreateError(null);
      setName(wizardSeed?.name || '');
      setTemplate(wizardSeed?.template || 'novel');
      setTargetSeriesId(wizardSeed?.seriesId || '');
    }
  }, [isNewProjectModalOpen, wizardSeed]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setCreateError(null);
    try {
      await createBlankProject(
        name.trim() || undefined,
        template,
        targetSeriesId || null,
      );
      closeModal();
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isWizardOpen) return null;

  return (
    <AnimatePresence>
      {isNewProjectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="absolute inset-0 bg-black/40"
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="studio-dialog relative flex max-h-[calc(100dvh-32px)] w-full max-w-md flex-col overflow-y-auto p-7 shadow-xl outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="new-project-title"
                  className="text-[20px] font-semibold"
                >
                  创建空白作品
                </h2>
                <p className="mt-1 text-[13px] text-zinc-600 dark:text-zinc-400">
                  创建第一章，随时可以打开 AI 伴写。
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={closeModal}
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="project-title"
                  className="mb-2 block text-[13px] font-medium"
                >
                  作品名称{' '}
                  <span className="font-normal text-zinc-500">
                    （可稍后填写）
                  </span>
                </label>
                <input
                  id="project-title"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="给故事起个名字"
                  autoComplete="off"
                  autoFocus
                  data-autofocus
                  className={fieldClass}
                />
              </div>

              <fieldset>
                <legend className="mb-2 text-[13px] font-medium">
                  作品类型
                </legend>
                <div className="grid grid-cols-2 gap-3 text-[13px]">
                  <label className="project-kind">
                    <input
                      type="radio"
                      name="project-template"
                      value="novel"
                      aria-label="长篇小说"
                      checked={template === 'novel'}
                      onChange={() => setTemplate('novel')}
                      className="accent-accent"
                    />
                    <span><strong>长篇小说</strong><small>分卷、分章，慢慢展开</small></span>
                  </label>
                  <label className="project-kind">
                    <input
                      type="radio"
                      name="project-template"
                      value="short-story"
                      aria-label="短篇故事"
                      checked={template === 'short-story'}
                      onChange={() => setTemplate('short-story')}
                      className="accent-accent"
                    />
                    <span><strong>短篇故事</strong><small>从一章开始，随时扩写</small></span>
                  </label>
                </div>
              </fieldset>

              {series.length > 0 && (
                <div>
                  <label
                    htmlFor="project-workspace"
                    className="mb-2 block text-[13px] font-medium"
                  >
                    所属系列
                  </label>
                  <select
                    id="project-workspace"
                    value={targetSeriesId}
                    onChange={(event) =>
                      setTargetSeriesId(event.target.value)
                    }
                    className={fieldClass}
                  >
                    <option value="">不属于系列（单本书）</option>
                    {series.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <p className="text-[12px] leading-relaxed text-[var(--label-secondary)]">创建后会打开第一章。正文自动保存，书名可以随时修改。</p>
              {createError !== null && (
                <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/30 dark:text-rose-200">
                  <p role="alert">暂时无法创建作品。填写的内容已保留，可以重试。</p>
                  <details className="mt-2">
                    <summary className="cursor-pointer">查看错误详情</summary>
                    <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words text-[11px]">{createError}</pre>
                  </details>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    closeModal();
                    setIsWizardOpen(true, {
                      name: name.trim(),
                      template,
                      seriesId: targetSeriesId || null,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded text-[13px] text-zinc-600 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {wizardSeed ? '继续 AI 构思' : '用 AI 构思故事'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary px-4 py-2 text-[13px] disabled:opacity-40"
                >
                  {isSubmitting ? '正在创建…' : createError !== null ? '重试创建' : '开始写作'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

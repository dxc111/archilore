import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkles } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';

const fieldClass =
  'w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#5671CB]/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';

export const NewProjectModal: React.FC = () => {
  const {
    isNewProjectModalOpen,
    setIsNewProjectModalOpen,
    createBlankProject,
    setIsWizardOpen,
    wizardSeed,
  } = useProjectStore();
  const { workspaces, activeWorkspaceId } = useWorkspaceStore();
  const [name, setName] = useState('');
  const [template, setTemplate] = useState<'novel' | 'short-story'>('novel');
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(
    activeWorkspaceId || 'default',
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const closeModal = () => setIsNewProjectModalOpen(false);
  const dialogRef = useDialog(isNewProjectModalOpen, closeModal);

  useEffect(() => {
    if (isNewProjectModalOpen) {
      setName(wizardSeed?.name || '');
      setTemplate(wizardSeed?.template || 'novel');
      setTargetWorkspaceId(
        wizardSeed?.workspaceId || activeWorkspaceId || 'default',
      );
    }
  }, [isNewProjectModalOpen, activeWorkspaceId, wizardSeed]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await createBlankProject(
        name.trim() || undefined,
        template,
        targetWorkspaceId,
      );
      closeModal();
    } catch (error) {
      showToast(
        `创建失败：${error instanceof Error ? error.message : String(error)}`,
        'error',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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
            className="relative flex max-h-[calc(100dvh-32px)] w-full max-w-md flex-col overflow-y-auto rounded-xl bg-white p-6 text-zinc-900 shadow-xl outline-none dark:bg-[#18181B] dark:text-zinc-100"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="new-project-title"
                  className="text-[16px] font-semibold"
                >
                  开始新作品
                </h2>
                <p className="mt-1 text-[13px] text-zinc-600 dark:text-zinc-400">
                  创建后打开第一章，直接开始写作。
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
                <div className="flex gap-5 text-[13px]">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="project-template"
                      value="novel"
                      checked={template === 'novel'}
                      onChange={() => setTemplate('novel')}
                      className="accent-[#5671CB]"
                    />
                    长篇小说
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="project-template"
                      value="short-story"
                      checked={template === 'short-story'}
                      onChange={() => setTemplate('short-story')}
                      className="accent-[#5671CB]"
                    />
                    短篇故事
                  </label>
                </div>
              </fieldset>

              {workspaces.length > 1 && (
                <div>
                  <label
                    htmlFor="project-workspace"
                    className="mb-2 block text-[13px] font-medium"
                  >
                    所属系列
                  </label>
                  <select
                    id="project-workspace"
                    value={targetWorkspaceId}
                    onChange={(event) =>
                      setTargetWorkspaceId(event.target.value)
                    }
                    className={fieldClass}
                  >
                    {workspaces.map((workspace) => (
                      <option key={workspace.id} value={workspace.id}>
                        {workspace.name}
                      </option>
                    ))}
                  </select>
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
                      workspaceId: targetWorkspaceId,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded text-[13px] text-zinc-600 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {wizardSeed ? '继续 AI 构思' : '先用 AI 构思大纲'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary px-4 py-2 text-[13px] disabled:opacity-40"
                >
                  {isSubmitting ? '正在创建…' : '开始写作'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

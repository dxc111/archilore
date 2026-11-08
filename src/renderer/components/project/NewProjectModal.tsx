import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useSeriesStore } from '../../stores/series.store';
import { Button, Dialog, Field, Notice } from '../ui';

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
    <Dialog
      open={isNewProjectModalOpen}
      onClose={closeModal}
      size="sm"
      title="创建空白作品"
      description="创建第一章，随时可以打开 AI 伴写。"
      footerAlign="between"
      footer={<>
        <Button
          variant="ghost"
          disabled={isSubmitting}
          onClick={() => {
            closeModal();
            setIsWizardOpen(true, { name: name.trim(), template, seriesId: targetSeriesId || null });
          }}
        >
          <Sparkles />
          {wizardSeed ? '继续 AI 构思' : '用 AI 构思故事'}
        </Button>
        <Button type="submit" form="new-project-form" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? '正在创建…' : createError !== null ? '重试创建' : '开始写作'}
        </Button>
      </>}
    >
      <form id="new-project-form" onSubmit={handleCreate} className="space-y-6">
        <Field label="作品名称" htmlFor="project-title" optional="可稍后填写">
          <input
            id="project-title"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="给故事起个名字"
            autoComplete="off"
            data-autofocus
            className="ui-input"
          />
        </Field>

        <fieldset className="ui-field">
          <legend className="ui-label mb-2">作品类型</legend>
          <div className="grid grid-cols-2 gap-3">
            <label className="project-kind">
              <input type="radio" name="project-template" value="novel" aria-label="长篇小说"
                checked={template === 'novel'} onChange={() => setTemplate('novel')} />
              <span><strong>长篇小说</strong><small>分卷、分章，慢慢展开</small></span>
            </label>
            <label className="project-kind">
              <input type="radio" name="project-template" value="short-story" aria-label="短篇故事"
                checked={template === 'short-story'} onChange={() => setTemplate('short-story')} />
              <span><strong>短篇故事</strong><small>从一章开始，随时扩写</small></span>
            </label>
          </div>
        </fieldset>

        {series.length > 0 && (
          <Field label="所属系列" htmlFor="project-workspace">
            <select id="project-workspace" value={targetSeriesId} onChange={(event) => setTargetSeriesId(event.target.value)} className="ui-select">
              <option value="">不属于系列（单本书）</option>
              {series.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
        )}

        <p className="ui-hint">正文自动保存，书名以后也能改。</p>
        {createError !== null && (
          <Notice tone="danger" role="alert" details={createError}>暂时无法创建作品。填写的内容已保留，可以重试。</Notice>
        )}
      </form>
    </Dialog>
  );
};

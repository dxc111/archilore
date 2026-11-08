import React, { useState, useEffect, useRef } from 'react';
import { AlertCircle, Loader2, ChevronDown } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { showError, showToast } from '../../stores/toast.store';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  type ModelMeta,
} from '@shared/models';
import type { WizardOutput } from '@shared/types';
import { Button, Dialog, Field, Notice } from '../ui';
import { StoryDraftReview, type StoryDraftSelection } from './StoryDraftReview';

const providerNames: Record<string, string> = {
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  google: 'Google Gemini',
  anthropic: 'Anthropic Claude',
  'zai-coding-cn': '智谱 Coding Plan',
  zai: 'Z.AI',
  openrouter: 'OpenRouter',
  groq: 'Groq',
  ollama: 'Ollama',
  custom: '自定义端点',
};

export const StoryWizardModal: React.FC = () => {
  const {
    isWizardOpen,
    isNewProjectModalOpen,
    setIsWizardOpen,
    setIsNewProjectModalOpen,
    wizardSeed,
    previewStoryDraft,
    commitStoryDraft,
    isSettingsOpen,
    setIsSettingsOpen,
  } = useProjectStore();
  const { loadOutline } = useOutlineStore();
  const getSeries = useSeriesStore((state) => state.getSeries);
  const seriesId = wizardSeed?.seriesId ?? null;
  const targetSeries = getSeries(seriesId);
  const [prompt, setPrompt] = useState('');
  const [provider, setProvider] = useState('');
  const [modelId, setModelId] = useState('');
  const [models, setModels] = useState<ModelMeta[]>([]);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelId, setCustomModelId] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [draft, setDraft] = useState<WizardOutput | null>(null);
  const [selection, setSelection] = useState<StoryDraftSelection>({
    axiomIndices: [],
    protagonist: true,
    chapterIndices: [],
  });
  const [showModels, setShowModels] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const generationId = useRef(0);
  const [providers, setProviders] = useState<
    Awaited<ReturnType<Window['api']['byok']['getProviders']>>
  >([]);
  const closeModal = () => setIsWizardOpen(false);
  const titleRef = useRef<HTMLSpanElement>(null);
  const providerInfo = providers.find((item) => item.provider === provider);
  const savedDefault = providerInfo?.defaultModel;
  const providerName = providerNames[provider] || provider;
  const targetModelId = isCustomModel ? customModelId.trim() : modelId;
  const modelName =
    models.find((item) => item.id === targetModelId)?.name || targetModelId;
  const ready = Boolean(
    providerInfo &&
    (providerInfo.hasKey || provider === 'ollama' || provider === 'custom'),
  );
  const busy = isGenerating || isCommitting;
  const hasDraft = Boolean(draft);

  useEffect(() => {
    if (wizardSeed) return;
    generationId.current += 1;
    setDraft(null);
    setPrompt('');
    setIsGenerating(false);
    setErrorMessage('');
  }, [wizardSeed]);

  useEffect(() => {
    if (isWizardOpen && hasDraft) titleRef.current?.focus();
  }, [isWizardOpen, hasDraft]);

  // Only choose a provider on first use. Returning from settings never replaces the author's choice.
  useEffect(() => {
    if (!isWizardOpen || isSettingsOpen) return;
    let active = true;
    window.api.byok
      .getProviders()
      .then((list) => {
        if (!active) return;
        setProviders(list);
        setProvider(
          (current) =>
            current ||
            list.find((item) => item.hasKey)?.provider ||
            list[0]?.provider ||
            '',
        );
      })
      .catch((error: unknown) => {
        if (active)
          setErrorMessage(
            `无法读取模型配置：${error instanceof Error ? error.message : String(error)}`,
          );
      });
    return () => {
      active = false;
    };
  }, [isWizardOpen, isSettingsOpen]);

  useEffect(() => {
    if (!isWizardOpen || !provider) return;
    let active = true;
    window.api.byok
      .getModels(provider)
      .then((list) => {
        if (!active) return;
        const available = list.length ? list : getModelsForProvider(provider);
        setModels(available);
        setModelId(
          (current) =>
            current ||
            savedDefault ||
            available.find((item) => item.isDefault)?.id ||
            available[0]?.id ||
            '',
        );
      })
      .catch((error: unknown) => {
        if (!active) return;
        setModels(getModelsForProvider(provider));
        setModelId(
          (current) =>
            current || savedDefault || getDefaultModelForProvider(provider),
        );
        setErrorMessage(
          `无法读取模型列表：${error instanceof Error ? error.message : String(error)}`,
        );
      });
    return () => {
      active = false;
    };
  }, [isWizardOpen, provider, savedDefault]);

  const handleSyncModels = async () => {
    setIsSyncing(true);
    try {
      const result = await window.api.byok.fetchRemoteModels(provider);
      if (result.success) {
        setModels(result.models);
        setModelId((current) => current || result.models[0]?.id || '');
      } else {
        setErrorMessage(
          result.message || '未能获取模型列表，可以手动填写模型名称。',
        );
      }
    } catch (error) {
      setErrorMessage(
        `未能获取模型列表：${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleGenerate = async () => {
    if (busy || !prompt.trim() || !ready || !targetModelId || isSyncing) return;
    const requestId = ++generationId.current;
    setIsGenerating(true);
    setErrorMessage('');
    try {
      const next = await previewStoryDraft(
        prompt.trim(),
        provider,
        targetModelId,
      );
      if (requestId !== generationId.current) return;
      setDraft(next);
      setSelection({
        protagonist: Boolean(next.protagonist?.name),
        axiomIndices: next.axioms.map((_, index) => index),
        chapterIndices: next.outline.chapters.map((_, index) => index),
      });
      if (!useProjectStore.getState().isWizardOpen)
        showToast('已生成设定与大纲，可以在「开始新作品」里查看', 'info');
    } catch (error) {
      if (requestId !== generationId.current) return;
      setErrorMessage(`没有生成设定与大纲：${error instanceof Error ? error.message : String(error)}`);
      if (!useProjectStore.getState().isWizardOpen) showError('生成设定与大纲', error);
    } finally {
      if (requestId === generationId.current) setIsGenerating(false);
    }
  };

  const handleCommit = async () => {
    if (!draft || busy) return;
    setIsCommitting(true);
    setErrorMessage('');
    try {
      const chapters = draft.outline.chapters.filter((_, index) =>
        selection.chapterIndices.includes(index),
      );
      const chosenDraft = {
        ...draft,
        axioms: draft.axioms.filter((_, index) =>
          selection.axiomIndices.includes(index),
        ),
        // The service validates a complete outline even when its selection is off.
        outline: chapters.length
          ? { ...draft.outline, chapters }
          : draft.outline,
      };
      const result = await commitStoryDraft(
        chosenDraft,
        {
          axioms: chosenDraft.axioms.length > 0,
          protagonist: selection.protagonist,
          outline: chapters.length > 0,
        },
        seriesId,
      );
      await loadOutline(result.projectId);
      useAgentStore.getState().setActiveModel(provider, targetModelId);
      setDraft(null);
      setPrompt('');
    } catch (error) {
      setErrorMessage(
        `未能创建作品：${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      setIsCommitting(false);
    }
  };

  // Switching creation methods must not leave two interactive dialogs during exit.
  if (isNewProjectModalOpen) return null;

  return (
    <Dialog
      open={isWizardOpen}
      onClose={closeModal}
      size="md"
      title={
        <span ref={titleRef} tabIndex={-1} className="outline-none">
          {draft ? '选择要保留的内容' : '和 AI 开始新故事'}
        </span>
      }
      description={
        draft
          ? '确认后创建新作品，未勾选的内容不会加入。'
          : '从一个想法开始，生成设定、主角和章节梗概。'
      }
      bodyClassName="space-y-6"
      footerAlign="between"
      footer={<>
        <Button
          variant="ghost"
          disabled={isCommitting}
          onClick={() => {
            if (draft) {
              setDraft(null);
              setErrorMessage('');
            } else {
              closeModal();
              setIsNewProjectModalOpen(true);
            }
          }}
        >
          {draft ? '修改想法' : '创建空白作品'}
        </Button>
        <Button
          variant="primary"
          onClick={draft ? handleCommit : handleGenerate}
          disabled={
            busy ||
            (!draft &&
              (!prompt.trim() || !ready || !targetModelId || isSyncing))
          }
        >
          {busy && <Loader2 className="animate-spin" />}
          {isCommitting
            ? '正在创建…'
            : isGenerating
              ? '正在生成…'
              : draft
                ? '用所选内容创建作品'
                : '生成设定与大纲'}
        </Button>
      </>}
    >
      {draft ? (
        <>
          <p className="font-display text-[15px] font-semibold text-[var(--label)]">
            《{wizardSeed?.name.trim() || draft.projectName}》
            <span className="ml-2 font-ui text-[12px] font-normal text-[var(--label-tertiary)]">
              {wizardSeed?.template === 'short-story'
                ? '短篇故事'
                : '长篇小说'}
              {targetSeries ? ` · 系列《${targetSeries.name}》` : ''}
            </span>
          </p>
          <fieldset disabled={isCommitting} className="min-w-0">
            <StoryDraftReview
              draft={draft}
              selection={selection}
              onChange={setSelection}
              shortStory={wizardSeed?.template === 'short-story'}
            />
          </fieldset>
        </>
      ) : (
        <>
          <Field label="故事想法" htmlFor="story-draft-prompt">
            <textarea
              id="story-draft-prompt"
              rows={4}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (
                  (event.metaKey || event.ctrlKey) &&
                  event.key === 'Enter' &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();
                  void handleGenerate();
                }
              }}
              disabled={busy}
              placeholder="主角是谁？遇到了什么事？一句话也可以。"
              className="ui-textarea resize-y"
              autoFocus
              data-autofocus
              aria-describedby="story-draft-output"
            />
            <p id="story-draft-output" className="ui-hint">
              先预览，再选择要保留的内容。这里不会生成章节正文。
            </p>
          </Field>
          <fieldset disabled={busy} className="ui-field">
            <legend className="ui-label mb-2">作品类型</legend>
            <div className="flex items-center gap-5">
              {(['novel', 'short-story'] as const).map((template) => <label key={template} className="ui-check">
                <input type="radio" name="story-template" checked={(wizardSeed?.template || 'novel') === template}
                  onChange={() => setIsWizardOpen(true, { name: wizardSeed?.name || '', seriesId, template })} />
                {template === 'novel' ? '长篇小说' : '短篇故事'}
              </label>)}
            </div>
          </fieldset>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="min-w-0 break-words text-[var(--label-secondary)]">
                {provider
                  ? `${providerName} · ${modelName || '尚未选择模型'}`
                  : '正在读取模型配置…'}
              </span>
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={showModels}
                aria-controls="story-model-options"
                disabled={busy}
                onClick={() => setShowModels((open) => !open)}
                active={showModels}
              >
                更换模型
                <ChevronDown
                  className={`transition-transform ${showModels ? 'rotate-180' : ''}`}
                />
              </Button>
            </div>
            {showModels && (
              <div
                id="story-model-options"
                className="space-y-4 rounded-lg bg-[var(--fill-quaternary)] p-4"
              >
                <div className="ui-field">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="story-draft-provider" className="ui-label">
                      服务商
                    </label>
                    {ready && (
                      <Button
                        variant="link"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          setIsSettingsOpen(true, provider)
                        }
                      >
                        配置服务商
                      </Button>
                    )}
                  </div>
                  <select
                    id="story-draft-provider"
                    value={provider}
                    disabled={busy || isSyncing}
                    className="ui-select"
                    onChange={(event) => {
                      setProvider(event.target.value);
                      setModelId('');
                      setModels([]);
                      setIsCustomModel(false);
                      setCustomModelId('');
                      setErrorMessage('');
                    }}
                  >
                    {providers.map((item) => (
                      <option
                        key={item.provider}
                        value={item.provider}
                      >
                        {providerNames[item.provider] ||
                          item.provider}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ui-field">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="story-draft-model" className="ui-label">模型</label>
                    <Button
                      variant="link"
                      size="sm"
                      onClick={handleSyncModels}
                      disabled={isSyncing || busy}
                    >
                      {isSyncing ? '正在获取…' : '刷新列表'}
                    </Button>
                  </div>
                  <select
                    id="story-draft-model"
                    value={isCustomModel ? '__custom__' : modelId}
                    disabled={busy || isSyncing}
                    className="ui-select"
                    onChange={(event) => {
                      setIsCustomModel(
                        event.target.value === '__custom__',
                      );
                      if (event.target.value !== '__custom__')
                        setModelId(event.target.value);
                    }}
                  >
                    {!modelId && <option value="">选择模型</option>}
                    {models.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                    {modelId &&
                      !models.some((item) => item.id === modelId) && (
                        <option value={modelId}>{modelId}</option>
                      )}
                    <option value="__custom__">
                      手动填写模型名称
                    </option>
                  </select>
                  {isCustomModel && (
                    <input
                      aria-label="模型名称"
                      value={customModelId}
                      onChange={(event) =>
                        setCustomModelId(event.target.value)
                      }
                      disabled={busy}
                      placeholder="填写服务商提供的模型名称"
                      className="ui-input"
                    />
                  )}
                </div>
              </div>
            )}
            {provider && !ready && (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--label-secondary)]">
                <span>{providerName} 尚未配置。</span>
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => setIsSettingsOpen(true, provider)}
                >
                  配置 {providerName}
                </Button>
              </p>
            )}
          </div>
          <p className="ui-hint">
            只把故事想法发给所选模型。确认结果后才创建作品。
          </p>
        </>
      )}
      {errorMessage && (
        <Notice tone="danger" role="alert" icon={<AlertCircle />}>
          {errorMessage}
        </Notice>
      )}
      {isGenerating && (
        <p role="status" className="ui-hint">
          正在生成。可以先关闭窗口，稍后在「开始新作品」里查看。
        </p>
      )}
    </Dialog>
  );
};

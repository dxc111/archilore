import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, Loader2, ChevronDown } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useAgentStore } from '../../stores/agent.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { showToast } from '../../stores/toast.store';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  type ModelMeta,
} from '@shared/models';
import type { WizardOutput } from '@shared/types';
import { useDialog } from '../common/useDialog';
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
const fieldClass = 'studio-input disabled:opacity-60';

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
  const dialogRef = useDialog(isWizardOpen, closeModal);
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
    if (isWizardOpen && hasDraft)
      dialogRef.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [isWizardOpen, hasDraft, dialogRef]);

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
        showToast('设定与大纲已生成，可在“开始新作品”中继续查看。', 'info');
    } catch (error) {
      if (requestId !== generationId.current) return;
      const message = `未能生成大纲：${error instanceof Error ? error.message : String(error)}`;
      setErrorMessage(message);
      if (!useProjectStore.getState().isWizardOpen) showToast(message, 'error');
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
    <AnimatePresence>
      {isWizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="absolute inset-0 bg-black/40"
          />
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="relative w-full max-w-lg"
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="story-draft-title"
              tabIndex={-1}
              className="studio-dialog flex max-h-[calc(100dvh-32px)] flex-col overflow-hidden shadow-xl outline-none"
            >
              <div className="flex items-start justify-between gap-4 px-6 pt-5">
                <div>
                  <h2
                    id="story-draft-title"
                    tabIndex={-1}
                    className="text-lg font-semibold outline-none"
                  >
                    {draft ? '选择要保留的内容' : '和 AI 开始新故事'}
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {draft
                      ? '确认后创建新作品，未勾选的内容不会加入。'
                      : '从一个想法开始，生成设定、主角和章节梗概。'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={closeModal}
                  className="shrink-0 rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                {draft ? (
                  <>
                    <p className="font-medium">
                      《{wizardSeed?.name.trim() || draft.projectName}》
                      <span className="ml-2 text-[12px] font-normal text-zinc-500">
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
                    <div>
                      <label
                        htmlFor="story-draft-prompt"
                        className="mb-2 block text-[13px] font-medium"
                      >
                        故事想法
                      </label>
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
                        className={`${fieldClass} resize-y`}
                        autoFocus
                        data-autofocus
                        aria-describedby="story-draft-output"
                      />
                      <p
                        id="story-draft-output"
                        className="mt-2 text-[12px] text-zinc-600 dark:text-zinc-400"
                      >
                        先预览，再选择要保留的内容。这里不会生成章节正文。
                      </p>
                    </div>
                    <fieldset disabled={busy} className="flex items-center gap-5 text-[13px]">
                      <legend className="mb-2 text-xs text-[var(--label-secondary)]">作品类型</legend>
                      {(['novel', 'short-story'] as const).map((template) => <label key={template} className="flex items-center gap-2">
                        <input type="radio" name="story-template" checked={(wizardSeed?.template || 'novel') === template}
                          onChange={() => setIsWizardOpen(true, { name: wizardSeed?.name || '', seriesId, template })} className="accent-accent" />
                        {template === 'novel' ? '长篇小说' : '短篇故事'}
                      </label>)}
                    </fieldset>
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="min-w-0 break-words text-zinc-600 dark:text-zinc-400">
                          {provider
                            ? `${providerName} · ${modelName || '尚未选择模型'}`
                            : '正在读取模型配置…'}
                        </span>
                        <button
                          type="button"
                          aria-expanded={showModels}
                          aria-controls="story-model-options"
                          disabled={busy}
                          onClick={() => setShowModels((open) => !open)}
                          className="inline-flex shrink-0 items-center gap-1 rounded text-zinc-600 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
                        >
                          更换模型
                          <ChevronDown
                            className={`h-3 w-3 ${showModels ? 'rotate-180' : ''}`}
                          />
                        </button>
                      </div>
                      {showModels && (
                        <div
                          id="story-model-options"
                          className="space-y-3 rounded-lg bg-zinc-50 p-3 dark:bg-zinc-900/60"
                        >
                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-3 text-[12px]">
                              <label htmlFor="story-draft-provider">
                                服务商
                              </label>
                              {ready && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setIsSettingsOpen(true, provider)
                                  }
                                  className="rounded text-zinc-600 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400"
                                >
                                  配置服务商
                                </button>
                              )}
                            </div>
                            <select
                              id="story-draft-provider"
                              value={provider}
                              disabled={busy || isSyncing}
                              className={fieldClass}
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
                          <div>
                            <div className="mb-1.5 flex items-center justify-between gap-3 text-[12px]">
                              <label htmlFor="story-draft-model">模型</label>
                              <button
                                type="button"
                                onClick={handleSyncModels}
                                disabled={isSyncing || busy}
                                className="rounded text-zinc-600 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400"
                              >
                                {isSyncing ? '正在获取…' : '刷新列表'}
                              </button>
                            </div>
                            <select
                              id="story-draft-model"
                              value={isCustomModel ? '__custom__' : modelId}
                              disabled={busy || isSyncing}
                              className={fieldClass}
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
                                className={`${fieldClass} mt-2`}
                              />
                            )}
                          </div>
                        </div>
                      )}
                      {provider && !ready && (
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-zinc-600 dark:text-zinc-400">
                          <span>{providerName} 尚未配置。</span>
                          <button
                            type="button"
                            onClick={() => setIsSettingsOpen(true, provider)}
                            className="rounded text-[var(--accent)]"
                          >
                            配置 {providerName}
                          </button>
                        </p>
                      )}
                    </div>
                    <p className="text-[12px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                      只将上面填写的故事想法发送给所选模型服务。确认结果后才会创建作品。
                    </p>
                  </>
                )}
                {errorMessage && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 text-[12px] leading-relaxed"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <p>{errorMessage}</p>
                  </div>
                )}
                {isGenerating && (
                  <p
                    role="status"
                    className="text-[12px] text-zinc-600 dark:text-zinc-400"
                  >
                    正在构思，可以关闭窗口，稍后从“开始新作品”回来查看。
                  </p>
                )}
              </div>

              <div className="record-footer flex-wrap gap-3">
                <button
                  type="button"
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
                  className="rounded text-[13px] text-zinc-600 hover:text-zinc-900 disabled:opacity-40 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {draft ? '修改想法' : '创建空白作品'}
                </button>
                <button
                  type="button"
                  onClick={draft ? handleCommit : handleGenerate}
                  disabled={
                    busy ||
                    (!draft &&
                      (!prompt.trim() || !ready || !targetModelId || isSyncing))
                  }
                  className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-[13px] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {isCommitting
                    ? '正在创建…'
                    : isGenerating
                      ? '正在构思…'
                      : draft
                        ? '用所选内容创建作品'
                        : '生成设定与大纲'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

// ============================================================================
// Archilore — 创作向导弹窗 (Story Wizard - Lucide + Motion 物理动画版)
// 一句话构思，Pi Agent 30秒解构世界观与大纲，具备平滑弹性进出过渡
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  AlertTriangle,
  AlertCircle,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { showToast } from '../../stores/toast.store';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';
import type { WizardOutput } from '@shared/types/index.js';
import { MANUSCRIPT_LEAVES_NOTICE, type WizardSelection } from '@shared/manuscript-rules';
import { useDialog } from '../common/useDialog';

const fieldClass =
  'w-full px-3 py-2 rounded-lg border border-[var(--separator)] bg-[var(--control)] text-[13px] text-[var(--label)] placeholder:text-[var(--label-tertiary)] focus:outline-none focus:ring-2 focus:ring-[#5671CB]/25';

export const StoryWizardModal: React.FC = () => {
  const { isWizardOpen, setIsWizardOpen, wizardSeed, previewStoryDraft, commitStoryDraft, isSettingsOpen, setIsSettingsOpen } =
    useProjectStore();
  const { loadOutline } = useOutlineStore();
  const { workspaces, getActiveWorkspace } = useWorkspaceStore();
  const activeWorkspace = getActiveWorkspace();

  const [prompt, setPrompt] = useState('');
  const [provider, setProvider] = useState('zai-coding-cn');
  const [modelId, setModelId] = useState('glm-5.3-flash');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider('zai-coding-cn'));
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelId, setCustomModelId] = useState('');
  const [draft, setDraft] = useState<WizardOutput | null>(null);
  const [selection, setSelection] = useState<WizardSelection>({
    axioms: true,
    protagonist: true,
    outline: true,
  });
  const [showModels, setShowModels] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [providers, setProviders] = useState<
    Array<{ provider: string; hasKey: boolean; enabled: boolean; defaultModel?: string }>
  >([]);
  const closeModal = () => {
    if (!loading) setIsWizardOpen(false);
  };
  const dialogRef = useDialog(isWizardOpen, closeModal);

  const loadModelsForProvider = async (p: string) => {
    try {
      const list = await window.api.byok.getModels(p);
      if (list && list.length > 0) {
        setModels(list);
        return list;
      }
    } catch {
      // ignore
    }
    const fallback = getModelsForProvider(p);
    setModels(fallback);
    return fallback;
  };

  const refreshProviders = async () => {
    try {
      const list = await window.api.byok.getProviders();
      setProviders(list);
      let activeP = provider;
      const current = list.find((p) => p.provider === provider);
      if (current?.defaultModel) {
        setModelId(current.defaultModel);
      } else {
        setModelId(getDefaultModelForProvider(provider));
      }

      if (!current?.hasKey) {
        const available = list.find((p) => p.hasKey);
        if (available) {
          activeP = available.provider;
          setProvider(available.provider);
          setModelId(available.defaultModel || getDefaultModelForProvider(available.provider));
        }
      }
      await loadModelsForProvider(activeP);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isWizardOpen) {
      refreshProviders();
      setErrorMessage('');
      setDraft(null);
    }
  }, [isWizardOpen, isSettingsOpen]);

  const handleSyncModels = async () => {
    setIsSyncing(true);
    try {
      const res = await window.api.byok.fetchRemoteModels(provider);
      if (res.success && res.models) {
        setModels(res.models);
        showToast(res.message || `成功同步 ${res.count} 个模型`, 'success');
      } else {
        showToast(res.message || '模型同步失败', 'error');
      }
    } catch (err) {
      showToast(
        `同步失败: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const currentProviderInfo = providers.find((p) => p.provider === provider);
  const hasKey = currentProviderInfo?.hasKey ?? false;

  const activeMeta =
    models.find((m) => m.id === modelId) || findModelMeta(provider, modelId);
  const targetModelId = isCustomModel ? customModelId.trim() : modelId;

  const handleProviderChange = async (newProvider: string) => {
    setProvider(newProvider);
    setIsCustomModel(false);
    setCustomModelId('');
    const pInfo = providers.find((p) => p.provider === newProvider);
    const def = pInfo?.defaultModel || getDefaultModelForProvider(newProvider);
    setModelId(def);
    await loadModelsForProvider(newProvider);
  };

  const handleModelSelectChange = (val: string) => {
    if (val === '__custom__') {
      setIsCustomModel(true);
    } else {
      setIsCustomModel(false);
      setModelId(val);
    }
  };

  const handleCreate = async () => {
    if (!prompt.trim()) return;
    if (!targetModelId) {
      setErrorMessage('请输入或选择有效的模型 ID');
      return;
    }
    if (!hasKey) {
      setErrorMessage(`尚未配置 ${provider.toUpperCase()} 的 API Key，请点击下方按钮前往配置。`);
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setLoadingStep('正在生成待确认的草稿…');

    try {
      const nextDraft = await previewStoryDraft(prompt, provider, targetModelId);
      setDraft(nextDraft);
      setSelection({
        axioms: nextDraft.axioms.length > 0,
        protagonist: Boolean(nextDraft.protagonist?.name),
        outline: nextDraft.outline.chapters.length > 0,
        axiomTitles: nextDraft.axioms.map((axiom) => axiom.title),
        chapterTitles: nextDraft.outline.chapters.map((chapter) => chapter.title),
      });
      setLoadingStep('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  const handleCommit = async () => {
    if (!draft) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await commitStoryDraft(draft, selection, activeWorkspace?.id);
      await loadOutline(res.projectId);
      showToast('已写入这本书。去掉的条目不会进入作品。', 'success');
      setDraft(null);
      setIsWizardOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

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
            className="popup-surface flex max-h-[min(640px,calc(100vh-48px))] flex-col overflow-hidden rounded-xl text-[var(--label)] shadow-[0_12px_32px_rgba(0,0,0,0.16)] outline-none"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--separator)] px-5 pb-3 pt-4">
              <div className="min-w-0">
                <h2 id="story-draft-title" className="text-[15px] font-semibold text-[var(--label)]">
                  生成待确认的草稿
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--label-secondary)]">
                  先生成草稿。确认后才会写入这本书。
                  {workspaces.length > 1 ? ` 归入${activeWorkspace?.name || '当前系列'}。` : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭"
                onClick={closeModal}
                disabled={loading}
                className="shrink-0 cursor-pointer rounded-md p-1 text-[var(--label-tertiary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4">
              {draft && (
                <div className="space-y-3 text-[13px]">
                  <div className="font-semibold">《{draft.projectName}》</div>
                  {draft.axioms
                    .filter((axiom) => (selection.axiomTitles || []).includes(axiom.title))
                    .map((axiom) => (
                      <div key={axiom.title} className="flex items-start justify-between gap-3">
                        <span>法则 {axiom.title}</span>
                        <button
                          type="button"
                          className="shrink-0 cursor-pointer text-[12px] text-[var(--label-tertiary)] hover:text-[var(--label)]"
                          onClick={() => {
                            const axiomTitles = (selection.axiomTitles || []).filter((title) => title !== axiom.title);
                            setSelection({ ...selection, axioms: axiomTitles.length > 0, axiomTitles });
                          }}
                        >
                          去掉
                        </button>
                      </div>
                    ))}
                  {selection.protagonist && draft.protagonist?.name && (
                    <div className="flex items-start justify-between gap-3">
                      <span>人物 {draft.protagonist.name}：{draft.protagonist.summary}</span>
                      <button
                        type="button"
                        className="shrink-0 cursor-pointer text-[12px] text-[var(--label-tertiary)] hover:text-[var(--label)]"
                        onClick={() => setSelection({ ...selection, protagonist: false })}
                      >
                        去掉
                      </button>
                    </div>
                  )}
                  {draft.outline.chapters
                    .filter((chapter) => (selection.chapterTitles || []).includes(chapter.title))
                    .map((chapter) => (
                      <div key={chapter.title} className="flex items-start justify-between gap-3">
                        <span>
                          {chapter.title}
                          {chapter.synopsis ? `：${chapter.synopsis}` : ''}
                        </span>
                        <button
                          type="button"
                          className="shrink-0 cursor-pointer text-[12px] text-[var(--label-tertiary)] hover:text-[var(--label)]"
                          onClick={() => {
                            const chapterTitles = (selection.chapterTitles || []).filter((title) => title !== chapter.title);
                            setSelection({ ...selection, outline: chapterTitles.length > 0, chapterTitles });
                          }}
                        >
                          去掉
                        </button>
                      </div>
                    ))}
                  <p className="text-[12px] text-[var(--label-tertiary)]">写入后只记标题和梗概，正文留空。</p>
                </div>
              )}
              {!draft && (
              <>
              <div>
                <label htmlFor="story-draft-prompt" className="mb-1.5 block text-[12px] font-medium text-[var(--label-secondary)]">
                  故事梗概
                </label>
                <textarea
                  id="story-draft-prompt"
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !loading) {
                      e.preventDefault();
                      handleCreate();
                    }
                  }}
                  disabled={loading}
                  placeholder="例如：赛博朋克九龙城寨，一名能听见电路低语的仿生人针灸医师"
                  className={`${fieldClass} resize-none`}
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-between text-[12px] text-[var(--label-secondary)]">
                <span>
                  {wizardSeed?.name?.trim() ? `《${wizardSeed.name.trim()}》` : '未命名作品'}
                  {' · '}
                  {wizardSeed?.template === 'short-story' ? '短篇' : '长篇'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowModels((open) => !open)}
                  className="cursor-pointer text-[var(--accent)]"
                >
                  更换模型
                </button>
              </div>
              {showModels && (
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="story-draft-provider" className="text-[12px] font-medium text-[var(--label-secondary)]">
                      服务商
                    </label>
                    <span className="text-[12px] text-[var(--label-tertiary)]">
                      {hasKey ? '密钥已就绪' : '还没配密钥'}
                    </span>
                  </div>
                  <select
                    id="story-draft-provider"
                    value={provider}
                    onChange={(e) => handleProviderChange(e.target.value)}
                    disabled={loading}
                    className={fieldClass}
                  >
                    <option value="zai-coding-cn">智谱 GLM</option>
                    <option value="deepseek">DeepSeek</option>
                    <option value="openai">OpenAI</option>
                    <option value="google">Google Gemini</option>
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="zai">Z.AI</option>
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label htmlFor="story-draft-model" className="text-[12px] font-medium text-[var(--label-secondary)]">
                      模型
                    </label>
                    <button
                      type="button"
                      onClick={handleSyncModels}
                      disabled={isSyncing || loading}
                      className="inline-flex cursor-pointer items-center gap-1 text-[12px] text-[var(--accent)] disabled:opacity-50"
                      title="从服务商拉取最新模型"
                    >
                      <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? '同步中' : '同步'}</span>
                    </button>
                  </div>
                  <select
                    id="story-draft-model"
                    value={isCustomModel ? '__custom__' : modelId}
                    onChange={(e) => handleModelSelectChange(e.target.value)}
                    disabled={loading}
                    className={fieldClass}
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.tag ? `· ${m.tag}` : m.reasoning ? '· 会先想一想' : ''}
                      </option>
                    ))}
                    {!isCustomModel && modelId && !models.some((m) => m.id === modelId) && (
                      <option value={modelId}>{modelId}</option>
                    )}
                    <option value="__custom__">自己填写模型名称</option>
                  </select>
                  {isCustomModel && (
                    <input
                      type="text"
                      value={customModelId}
                      onChange={(e) => setCustomModelId(e.target.value)}
                      placeholder="例如 deepseek-chat"
                      className={`${fieldClass} mt-2`}
                    />
                  )}
                  {!isCustomModel && activeMeta?.description && (
                    <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--label-tertiary)]">
                      {activeMeta.description}
                    </p>
                  )}
                </div>
              </div>
              )}
              </>
              )}

              {!hasKey && (
                <div className="flex items-center justify-between gap-3 text-[12px] text-[var(--label-secondary)]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>还没配置这一个服务商的密钥，配好才能生成。</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="shrink-0 cursor-pointer text-[var(--accent)]"
                  >
                    去配置
                  </button>
                </div>
              )}

              {errorMessage && (
                <div className="flex items-start gap-2 text-[12px] text-[var(--label)]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">这次没有生成草稿</div>
                    <div className="mt-0.5 text-[var(--label-secondary)]">{errorMessage}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="shrink-0 cursor-pointer text-[var(--accent)]"
                  >
                    检查配置
                  </button>
                </div>
              )}

              {loading && loadingStep && (
                <div className="flex items-center gap-2 text-[12px] text-[var(--label-secondary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{loadingStep}</span>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-[var(--separator)] px-5 py-3">
              {!draft && (
                <p className="text-[12px] leading-relaxed text-[var(--label-tertiary)]">{MANUSCRIPT_LEAVES_NOTICE}</p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (draft) {
                      setDraft(null);
                      return;
                    }
                    closeModal();
                  }}
                  disabled={loading}
                  className="btn-secondary cursor-pointer px-3 py-1.5 text-[13px] disabled:opacity-40"
                >
                  {draft ? '放弃' : '取消'}
                </button>
                <button
                  type="button"
                  onClick={draft ? handleCommit : handleCreate}
                  disabled={loading || (!draft && !prompt.trim())}
                  className="btn-primary inline-flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{loading ? '正在生成…' : draft ? '写入这本书' : '生成草稿'}</span>
                </button>
              </div>
            </div>
          </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

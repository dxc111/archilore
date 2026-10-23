// ============================================================================
// Archilore — 创作向导弹窗 (Story Wizard - Lucide + Motion 物理动画版)
// 一句话构思，Pi Agent 30秒解构世界观与大纲，具备平滑弹性进出过渡
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  X,
  AlertTriangle,
  AlertCircle,
  Zap,
  Loader2,
  Cpu,
  BrainCircuit,
  Sliders,
  RefreshCw,
  Globe,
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
import type { WizardSelection } from '@shared/manuscript-rules';

export const StoryWizardModal: React.FC = () => {
  const { isWizardOpen, setIsWizardOpen, previewStoryDraft, commitStoryDraft, isSettingsOpen, setIsSettingsOpen } =
    useProjectStore();
  const { loadOutline } = useOutlineStore();
  const { getActiveWorkspace } = useWorkspaceStore();
  const activeWorkspace = getActiveWorkspace();

  const [prompt, setPrompt] = useState('蒸汽朋克机械侦探，调查雾夜连环失踪案');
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
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [providers, setProviders] = useState<
    Array<{ provider: string; hasKey: boolean; enabled: boolean; defaultModel?: string }>
  >([]);

  // 快捷键 Escape 监听
  useEffect(() => {
    if (!isWizardOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        e.preventDefault();
        setIsWizardOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isWizardOpen, loading, setIsWizardOpen]);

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
    setLoadingStep('筑界创作助手正在解析故事灵感...');

    const timer1 = setTimeout(() => {
      setLoadingStep('正在构建设定法则与故事背景体系...');
    }, 3000);

    const timer2 = setTimeout(() => {
      setLoadingStep('正在雕琢出场人物档案与形象视觉提示...');
    }, 7000);

    const timer3 = setTimeout(() => {
      setLoadingStep('正在规划第一卷与初始章节主线大纲...');
    }, 12000);

    try {
      const nextDraft = await previewStoryDraft(prompt, provider, targetModelId);
      setDraft(nextDraft);
      setSelection({ axioms: true, protagonist: true, outline: true });
      setLoadingStep('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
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
      showToast('已写入勾选的草稿。没勾选的不会进入作品。', 'success');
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
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading) setIsWizardOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col"
          >
            <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex justify-between items-center bg-zinc-50/80 dark:bg-zinc-800/40">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#5671CB]/10 text-[#5671CB]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold">生成待确认的草稿</h2>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-normal border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      {activeWorkspace?.name || '默认宇宙'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    先生成草稿。勾选并确认后，才会写入这本书。
                  </p>
                </div>
              </div>
              <button
                onClick={() => !loading && setIsWizardOpen(false)}
                disabled={loading}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1 rounded-lg transition hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {draft && (
                <div className="space-y-3 text-sm">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">《{draft.projectName}》</div>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selection.axioms}
                      onChange={(e) => setSelection({ ...selection, axioms: e.target.checked })}
                    />
                    <span>法则 {draft.axioms.map((axiom) => axiom.title).join('、') || '无'}</span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selection.protagonist}
                      onChange={(e) => setSelection({ ...selection, protagonist: e.target.checked })}
                    />
                    <span>人物 {draft.protagonist?.name}：{draft.protagonist?.summary}</span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selection.outline}
                      onChange={(e) => setSelection({ ...selection, outline: e.target.checked })}
                    />
                    <span>
                      大纲 {draft.outline.chapters.map((chapter) => chapter.title).join('、')}
                      。确认后只记标题和梗概，正文留空。
                    </span>
                  </label>
                </div>
              )}
              {!draft && (
              <>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  故事核心灵感 / 创作梗概
                </label>
                <textarea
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
                  placeholder="例如：赛博朋克九龙城寨，一名能听见电路低语的仿生人针灸医师..."
                  className="w-full px-3.5 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:ring-2 focus:ring-[#5671CB] focus:outline-none transition resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      模型服务商 (Provider)
                    </label>
                    <span className={`text-[10px] flex items-center gap-1 ${hasKey ? 'text-emerald-500 font-medium' : 'text-amber-500 font-medium'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${hasKey ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      {hasKey ? '已就绪' : '未配密钥'}
                    </span>
                  </div>
                  <select
                    value={provider}
                    onChange={(e) => handleProviderChange(e.target.value)}
                    disabled={loading}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    <option value="zai-coding-cn">智谱 GLM Coding Plan (专享端点)</option>
                    <option value="deepseek">DeepSeek (官方端点)</option>
                    <option value="openai">OpenAI (官方端点)</option>
                    <option value="google">Google Gemini (官方端点)</option>
                    <option value="anthropic">Anthropic Claude (官方端点)</option>
                    <option value="openrouter">OpenRouter (多模型网关)</option>
                    <option value="zai">Z.AI Coding (国际端点)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    作品体裁模版
                  </label>
                  <select
                    disabled
                    className="w-full px-3 py-2 text-xs bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg"
                  >
                    <option>长篇小说 (Epic Novel)</option>
                  </select>
                </div>
              </div>

              {/* 动态模型选择列表 */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      选择具体创作模型 (Model)
                    </label>
                    <button
                      type="button"
                      onClick={handleSyncModels}
                      disabled={isSyncing || loading}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-[#5671CB] dark:text-[#9cb1f7] bg-[#5671CB]/10 hover:bg-[#5671CB]/15 rounded border border-[#5671CB]/20 transition disabled:opacity-50 cursor-pointer"
                      title="从服务商官方端点同步最新模型列表"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? '同步中' : '同步模型'}</span>
                    </button>
                  </div>
                  {activeMeta?.contextWindow && (
                    <span className="text-[10px] text-zinc-400">
                      上下文容量: {(activeMeta.contextWindow / 1000).toFixed(0)}K Tokens
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2">
                  <select
                    value={isCustomModel ? '__custom__' : modelId}
                    onChange={(e) => handleModelSelectChange(e.target.value)}
                    disabled={loading}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none font-medium text-zinc-800 dark:text-zinc-200"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.tag ? `[${m.tag}]` : m.reasoning ? '[思维链]' : ''}
                      </option>
                    ))}
                    {!isCustomModel && modelId && !models.some((m) => m.id === modelId) && (
                      <option value={modelId}>
                        {modelId} (当前已选)
                      </option>
                    )}
                    <option value="__custom__">✏️ 自定义输入模型 ID (Custom Model)...</option>
                  </select>

                  {/* 自定义模型输入框 */}
                  {isCustomModel && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="pt-1"
                    >
                      <input
                        type="text"
                        value={customModelId}
                        onChange={(e) => setCustomModelId(e.target.value)}
                        placeholder="输入厂商合规模型名称，如 deepseek-chat 或 gpt-4o-2024-11-20"
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#18181B] border border-[#5671CB]/40 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#5671CB] font-mono"
                      />
                    </motion.div>
                  )}
                </div>

                {/* 当前模型特性卡片 */}
                {!isCustomModel && activeMeta && (
                  <div className="mt-2 p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-700/70 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-300">
                    <div className="flex items-center gap-2 truncate pr-2">
                      <Cpu className="w-3.5 h-3.5 text-[#5671CB] shrink-0" />
                      <span className="truncate">{activeMeta.description || activeMeta.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeMeta.reasoning && (
                        <span className="px-1.5 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 text-[10px] font-medium flex items-center gap-1">
                          <BrainCircuit className="w-2.5 h-2.5" />
                          <span>思维链</span>
                        </span>
                      )}
                      {activeMeta.contextWindow && activeMeta.contextWindow >= 500000 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 text-[10px] font-medium">
                          1M 超长
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
              </>
              )}

              {!hasKey && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>未配置 <strong>{provider.toUpperCase()}</strong> API Key，需要配置后方可生成</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white font-medium rounded-lg shadow-xs transition cursor-pointer"
                  >
                    前往配置
                  </button>
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="font-semibold">创世未完成</div>
                    <div className="text-[11px] opacity-90 mt-0.5">{errorMessage}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] cursor-pointer"
                  >
                    检查配置
                  </button>
                </div>
              )}

              {loading && (
                <div className="p-3.5 bg-[#5671CB]/5 dark:bg-[#5671CB]/10 border border-[#5671CB]/20 rounded-xl flex items-center gap-3">
                  <Loader2 className="w-4 h-4 text-[#5671CB] animate-spin shrink-0" />
                  <span className="text-xs text-[#5671CB] dark:text-[#9cb1f7] font-medium animate-pulse">
                    {loadingStep}
                  </span>
                </div>
              )}
            </div>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/40 border-t border-zinc-100 dark:border-zinc-800 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (draft) {
                    setDraft(null);
                    return;
                  }
                  setIsWizardOpen(false);
                }}
                disabled={loading}
                className="px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-700 rounded-lg transition cursor-pointer"
              >
                {draft ? '放弃' : '取消'}
              </button>
              <button
                type="button"
                onClick={draft ? handleCommit : handleCreate}
                disabled={loading || (!draft && !prompt.trim())}
                className="btn-primary px-5 py-2 text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在规划故事...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5" />
                    <span>{draft ? '写入勾选的草稿' : '生成待确认的草稿'}</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// ============================================================================
// ArchiLore — BYOK 凭据设置弹窗 (Settings Modal - Lucide + Motion 升级版)
// 安全硬件钥匙串存储，直连 LLM 官方端点，带弹性退出动画
// ============================================================================

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Key, Lock, Check, X, Shield, Cpu, Sparkles, RefreshCw } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showToast } from '../../stores/toast.store';

const PROVIDER_METAS: Record<string, { label: string; badge: string; hint: string }> = {
  'zai-coding-cn': {
    label: '智谱 Coding Plan',
    badge: 'open.bigmodel.cn 专享端点',
    hint: '智谱开放平台个人/团队编程套餐 API Key，专属端点：https://open.bigmodel.cn/api/coding/paas/v4，扣减套餐额度，享 1M 极速流式上下文。',
  },
  openai: {
    label: 'OpenAI',
    badge: 'GPT-4o 官方直连',
    hint: '支持 platform.openai.com 官方 API Key。',
  },
  deepseek: {
    label: 'DeepSeek',
    badge: 'V3 / R1 官方直连',
    hint: '支持 api.deepseek.com 官方 API Key。',
  },
  google: {
    label: 'Google Gemini',
    badge: 'Gemini 2.5 官方直连',
    hint: '支持 Google AI Studio 官方 API Key。',
  },
  anthropic: {
    label: 'Anthropic Claude',
    badge: 'Claude 3.5 官方直连',
    hint: '支持 console.anthropic.com 官方 API Key。',
  },
  openrouter: {
    label: 'OpenRouter',
    badge: '聚合中继网关',
    hint: '支持 openrouter.ai 统一 API Key。',
  },
  zai: {
    label: 'Z.AI Coding (Global)',
    badge: 'api.z.ai 国际端点',
    hint: '支持 Z.AI 国际版 Coding Plan 套餐。',
  },
};

import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';

export const SettingsModal: React.FC = () => {
  const { isSettingsOpen, setIsSettingsOpen } = useProjectStore();
  const [providers, setProviders] = useState<
    Array<{ provider: string; hasKey: boolean; enabled: boolean; defaultModel?: string }>
  >([]);
  const [selectedProvider, setSelectedProvider] = useState('zai-coding-cn');
  const [selectedModel, setSelectedModel] = useState('glm-5.3-flash');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider('zai-coding-cn'));
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const [inputKey, setInputKey] = useState('');
  const [savedStatus, setSavedStatus] = useState('');

  // 快捷键 Escape 监听
  useEffect(() => {
    if (!isSettingsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSettingsOpen, setIsSettingsOpen]);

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

  const loadProviders = async () => {
    try {
      const list = await window.api.byok.getProviders();
      setProviders(list);
      const current = list.find((item) => item.provider === selectedProvider);
      const def = current?.defaultModel || getDefaultModelForProvider(selectedProvider);
      setSelectedModel(def);
      await loadModelsForProvider(selectedProvider);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isSettingsOpen) {
      loadProviders();
      setInputKey('');
      setSavedStatus('');
    }
  }, [isSettingsOpen]);

  const handleProviderSelect = async (p: string) => {
    setSelectedProvider(p);
    setIsCustomModel(false);
    setCustomModelText('');
    const pInfo = providers.find((item) => item.provider === p);
    const def = pInfo?.defaultModel || getDefaultModelForProvider(p);
    setSelectedModel(def);
    await loadModelsForProvider(p);
  };

  const handleModelSelect = (val: string) => {
    if (val === '__custom__') {
      setIsCustomModel(true);
    } else {
      setIsCustomModel(false);
      setSelectedModel(val);
    }
  };

  const handleSyncModels = async () => {
    setIsSyncing(true);
    try {
      const res = await window.api.byok.fetchRemoteModels(selectedProvider);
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

  const activeMeta =
    models.find((m) => m.id === selectedModel) ||
    findModelMeta(selectedProvider, selectedModel);
  const targetModel = isCustomModel ? customModelText.trim() : selectedModel;

  const handleSaveConfig = async () => {
    if (!window?.api?.byok) {
      showToast('桌面端核心安全桥接 (Electron Preload) 未就绪，请重启应用', 'error');
      return;
    }
    try {
      if (inputKey.trim()) {
        await window.api.byok.saveKey(selectedProvider, inputKey.trim());
        setInputKey('');
      }
      if (targetModel) {
        await window.api.byok.saveDefaultModel(selectedProvider, targetModel);
      }
      setSavedStatus('已加密存储凭据并保存默认模型');
      showToast(`${selectedProvider.toUpperCase()} 配置与默认模型已保存`, 'success');
      const updated = await window.api.byok.getProviders();
      setProviders(updated);
      setTimeout(() => setSavedStatus(''), 3000);
    } catch (err) {
      showToast(`保存失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  return (
    <AnimatePresence>
      {isSettingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSettingsOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-500" />
                  <span>真·BYOK 密钥配置</span>
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  自备 API Key 直连厂商端点，系统原生加密，杜绝云端中转
                </p>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* 已配置状态一览 */}
              <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                {Object.entries(PROVIDER_METAS).map(([p, meta]) => {
                  const info = providers.find((item) => item.provider === p);
                  const has = info?.hasKey;
                  return (
                    <div
                      key={p}
                      onClick={() => handleProviderSelect(p)}
                      className={`p-2 rounded-xl border flex items-center justify-between cursor-pointer transition ${
                        selectedProvider === p
                          ? 'ring-2 ring-sky-500/40 border-sky-500'
                          : ''
                      } ${
                        has
                          ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800'
                          : 'bg-gray-50 border-gray-200 dark:bg-gray-800/40 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <Cpu className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <div className="truncate">
                          <div className="font-semibold text-[11px] truncate">{meta.label}</div>
                          <div className="text-[9px] text-gray-400 truncate">{meta.badge}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-medium shrink-0 flex items-center gap-1 ${
                          has ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'
                        }`}
                      >
                        {has ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>就绪</span>
                          </>
                        ) : (
                          '未配'
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                  选择模型服务商
                </label>
                <select
                  value={selectedProvider}
                  onChange={(e) => handleProviderSelect(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 font-medium"
                >
                  <option value="zai-coding-cn">智谱 GLM Coding Plan (open.bigmodel.cn 专享端点)</option>
                  <option value="deepseek">DeepSeek (官方端点)</option>
                  <option value="openai">OpenAI (官方端点)</option>
                  <option value="google">Google Gemini (官方端点)</option>
                  <option value="anthropic">Anthropic Claude (官方端点)</option>
                  <option value="openrouter">OpenRouter (多模型网关)</option>
                  <option value="zai">Z.AI Coding Plan (国际端点)</option>
                </select>
              </div>

              {/* 默认创作模型选择 */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-2">
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      默认创作模型 (Default Model)
                    </label>
                    <button
                      type="button"
                      onClick={handleSyncModels}
                      disabled={isSyncing}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-sky-600 dark:text-sky-400 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 rounded-full border border-sky-200 dark:border-sky-800 transition disabled:opacity-50"
                      title="直连服务商官方接口拉取最新模型列表"
                    >
                      <RefreshCw className={`w-2.5 h-2.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? '正在同步...' : '从服务商同步'}</span>
                    </button>
                  </div>
                  {activeMeta?.contextWindow && (
                    <span className="text-[10px] text-gray-400">
                      {(activeMeta.contextWindow / 1000).toFixed(0)}K 上下文
                    </span>
                  )}
                </div>
                <select
                  value={isCustomModel ? '__custom__' : selectedModel}
                  onChange={(e) => handleModelSelect(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 font-medium"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.tag ? `[${m.tag}]` : m.reasoning ? '[思维链/推理]' : ''}
                    </option>
                  ))}
                  {!isCustomModel && selectedModel && !models.some((m) => m.id === selectedModel) && (
                    <option value={selectedModel}>
                      {selectedModel} (当前已存)
                    </option>
                  )}
                  <option value="__custom__">✏️ 自定义输入模型 ID...</option>
                </select>

                {isCustomModel && (
                  <div className="mt-2">
                    <input
                      type="text"
                      value={customModelText}
                      onChange={(e) => setCustomModelText(e.target.value)}
                      placeholder="输入自定义模型 ID，如 glm-5.3 或 deepseek-chat"
                      className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-sky-300 dark:border-sky-600 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* 服务商端点说明提示卡片 */}
              {PROVIDER_METAS[selectedProvider]?.hint && (
                <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/80 text-[11px] text-sky-800 dark:text-sky-300 leading-relaxed">
                  <div className="font-semibold mb-0.5 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-sky-500" />
                    <span>端点与额度说明:</span>
                  </div>
                  <div>{PROVIDER_METAS[selectedProvider].hint}</div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                  输入 API Key (如 sk-...)
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={inputKey}
                    onChange={(e) => setInputKey(e.target.value)}
                    placeholder="粘贴你的 API Key..."
                    className="w-full pl-8 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              {savedStatus && (
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-center font-medium text-[11px] flex items-center justify-center gap-1.5 animate-in fade-in">
                  <Shield className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{savedStatus}</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex justify-end gap-2">
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-lg transition"
              >
                完成
              </button>
              <button
                onClick={handleSaveConfig}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg shadow-sm transition flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>保存配置</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

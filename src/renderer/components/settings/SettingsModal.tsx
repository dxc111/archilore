// ============================================================================
// ArchiLore — BYOK 凭据设置弹窗 (Settings Modal - Lucide + Motion 升级版)
// 安全硬件钥匙串存储，直连 LLM 官方端点，具备实时连通性探测 (Test Connection)
// ============================================================================

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Key,
  Lock,
  Check,
  X,
  Shield,
  Cpu,
  Sparkles,
  RefreshCw,
  Zap,
  Globe,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showToast } from '../../stores/toast.store';

import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';

const PROVIDER_METAS: Record<
  string,
  { label: string; badge: string; hint: string; defaultUrlPlaceholder: string }
> = {
  deepseek: {
    label: 'DeepSeek',
    badge: '官方直连 · V3 / R1',
    hint: '支持 api.deepseek.com 官方 API Key。具备超强叙事架构力与深度思维链推理。',
    defaultUrlPlaceholder: 'https://api.deepseek.com',
  },
  openai: {
    label: 'OpenAI / Codex',
    badge: '官方直连 · GPT-4o / Codex',
    hint: '支持 platform.openai.com 官方 API Key。支持 Codex 结构化约束执行及 GPT-4o 全系列基座。',
    defaultUrlPlaceholder: 'https://api.openai.com/v1',
  },
  custom: {
    label: '自定义端点 (兼容 OpenAI)',
    badge: 'OneAPI / Ollama / 中继',
    hint: '支持 OneAPI、NewAPI、Ollama、vLLM 等任意兼容 OpenAI 规范的本地或中继反代端点。请在下方填写 Base URL。',
    defaultUrlPlaceholder: 'http://localhost:11434/v1 或 https://your-proxy.com/v1',
  },
  'zai-coding-cn': {
    label: '智谱 Coding Plan',
    badge: 'open.bigmodel.cn 专享端点',
    hint: '智谱开放平台个人/团队编程套餐 API Key，扣减套餐额度，享 1M 极速流式上下文。专属端点：https://open.bigmodel.cn/api/paas/v4。',
    defaultUrlPlaceholder: 'https://open.bigmodel.cn/api/paas/v4',
  },
  google: {
    label: 'Google Gemini',
    badge: 'Gemini 2.5 官方直连',
    hint: '支持 Google AI Studio 官方 API Key。具备百万 Token 极巨上下文窗口与多模态感知。',
    defaultUrlPlaceholder: 'https://generativelanguage.googleapis.com',
  },
  anthropic: {
    label: 'Anthropic Claude',
    badge: 'Claude 3.5 官方直连',
    hint: '支持 console.anthropic.com 官方 API Key。文学意境笔触优美细腻。',
    defaultUrlPlaceholder: 'https://api.anthropic.com',
  },
  openrouter: {
    label: 'OpenRouter',
    badge: '聚合中继网关',
    hint: '支持 openrouter.ai 统一 API Key，免翻墙一站式调用全球主流前沿大模型。',
    defaultUrlPlaceholder: 'https://openrouter.ai/api/v1',
  },
  zai: {
    label: 'Z.AI Coding (Global)',
    badge: 'api.z.ai 国际端点',
    hint: '支持 Z.AI 国际版 Coding Plan 套餐。',
    defaultUrlPlaceholder: 'https://api.z.ai/api/paas/v4',
  },
};

export const SettingsModal: React.FC = () => {
  const { isSettingsOpen, setIsSettingsOpen } = useProjectStore();
  const [providers, setProviders] = useState<
    Array<{
      provider: string;
      hasKey: boolean;
      enabled: boolean;
      defaultModel?: string;
      baseUrl?: string;
    }>
  >([]);
  const [selectedProvider, setSelectedProvider] = useState('deepseek');
  const [selectedModel, setSelectedModel] = useState('deepseek-chat');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider('deepseek'));
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelText, setCustomModelText] = useState('');
  const [inputKey, setInputKey] = useState('');
  const [inputBaseUrl, setInputBaseUrl] = useState('');
  const [savedStatus, setSavedStatus] = useState('');

  // 连通性测试状态
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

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
      setInputBaseUrl(current?.baseUrl || '');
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
      setTestResult(null);
    }
  }, [isSettingsOpen]);

  const handleProviderSelect = async (p: string) => {
    setSelectedProvider(p);
    setIsCustomModel(false);
    setCustomModelText('');
    setTestResult(null);
    setInputKey('');

    const pInfo = providers.find((item) => item.provider === p);
    setInputBaseUrl(pInfo?.baseUrl || '');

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
    setTestResult(null);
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

  // 触发连通性测试 (Test Connection)
  const handleTestConnection = async () => {
    if (!window?.api?.byok) {
      showToast('桌面端核心安全桥接 (Electron Preload) 未就绪，请重启应用', 'error');
      return;
    }
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await window.api.byok.testConnection({
        provider: selectedProvider,
        apiKey: inputKey.trim() || undefined,
        modelId: targetModel || undefined,
        baseUrl: inputBaseUrl.trim() || undefined,
      });
      setTestResult(res);
      if (res.success) {
        showToast(res.message, 'success');
      } else {
        showToast(res.message, 'error');
      }
    } catch (err: any) {
      const msg = err?.message || String(err);
      setTestResult({ success: false, message: `探测失败: ${msg}` });
      showToast(`测试失败: ${msg}`, 'error');
    } finally {
      setIsTesting(false);
    }
  };

  // 保存凭据、端点与默认模型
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
      if (inputBaseUrl !== undefined) {
        await window.api.byok.saveBaseUrl(selectedProvider, inputBaseUrl.trim());
      }
      if (targetModel) {
        await window.api.byok.saveDefaultModel(selectedProvider, targetModel);
      }
      setSavedStatus('已加密存储凭据并保存端点与默认模型');
      showToast(`${selectedProvider.toUpperCase()} 配置与默认模型已保存`, 'success');
      const updated = await window.api.byok.getProviders();
      setProviders(updated);
      setTimeout(() => setSavedStatus(''), 3000);
    } catch (err) {
      showToast(`保存失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  const currentProviderInfo = providers.find((item) => item.provider === selectedProvider);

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
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* 顶栏 */}
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center shrink-0">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-500" />
                  <span>真·BYOK 密钥与端点配置</span>
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  自备 API Key 直连厂商端点，系统原生加密存储，支持即时探测连通性
                </p>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-lg transition hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 滚动内容区 */}
            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* 服务商卡片栅格选择 */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  选择模型服务商 (Provider)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(PROVIDER_METAS).map(([p, meta]) => {
                    const info = providers.find((item) => item.provider === p);
                    const has = info?.hasKey;
                    const isSelected = selectedProvider === p;
                    return (
                      <div
                        key={p}
                        onClick={() => handleProviderSelect(p)}
                        className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition ${
                          isSelected
                            ? 'ring-2 ring-sky-500/40 border-sky-500 bg-sky-50/40 dark:bg-sky-950/20'
                            : has
                            ? 'bg-emerald-50/40 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800/80 hover:border-emerald-300'
                            : 'bg-gray-50 border-gray-200 dark:bg-gray-800/40 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <Cpu className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-sky-500' : 'text-gray-400'}`} />
                          <div className="truncate">
                            <div className="font-semibold text-[11px] truncate">{meta.label}</div>
                            <div className="text-[9.5px] text-gray-400 truncate">{meta.badge}</div>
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
                              <span>已就绪</span>
                            </>
                          ) : (
                            '未配置'
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 服务商端点说明提示卡片 */}
              {PROVIDER_METAS[selectedProvider]?.hint && (
                <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/80 text-[11px] text-sky-800 dark:text-sky-300 leading-relaxed">
                  <div className="font-semibold mb-0.5 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-sky-500" />
                    <span>端点特性与接入说明:</span>
                  </div>
                  <div>{PROVIDER_METAS[selectedProvider].hint}</div>
                </div>
              )}

              {/* API Base URL 输入项 */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    API Base URL (自定义端点 / 反代中继)
                  </label>
                  <span className="text-[10px] text-gray-400">留空则自动直连官方标准端点</span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    value={inputBaseUrl}
                    onChange={(e) => {
                      setInputBaseUrl(e.target.value);
                      setTestResult(null);
                    }}
                    placeholder={PROVIDER_METAS[selectedProvider]?.defaultUrlPlaceholder || 'https://...'}
                    className="w-full pl-8 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 font-mono text-[11px]"
                  />
                  <Globe className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                </div>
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
                      <span>{isSyncing ? '正在拉取...' : '拉取云端模型'}</span>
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
                  <option value="__custom__">✏️ 手动输入模型 ID...</option>
                </select>

                {isCustomModel && (
                  <div className="mt-2">
                    <input
                      type="text"
                      value={customModelText}
                      onChange={(e) => setCustomModelText(e.target.value)}
                      placeholder="输入自定义模型 ID，如 deepseek-chat 或 qwen2.5-72b"
                      className="w-full px-3 py-2 bg-white dark:bg-gray-900 border border-sky-300 dark:border-sky-600 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 text-xs font-mono"
                    />
                  </div>
                )}
              </div>

              {/* API Key 输入框 */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    输入 API Key (自备密钥)
                  </label>
                  {currentProviderInfo?.hasKey && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      已安全加密存储
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    type="password"
                    value={inputKey}
                    onChange={(e) => {
                      setInputKey(e.target.value);
                      setTestResult(null);
                    }}
                    placeholder={
                      currentProviderInfo?.hasKey
                        ? '••••••••••••••••••••••••  (若需修改请输入新密钥)'
                        : selectedProvider === 'custom'
                        ? '输入 API Key（本地端点如 Ollama 可留空）'
                        : '粘贴你的 API Key (如 sk-...)'
                    }
                    className="w-full pl-8 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 font-mono text-xs"
                  />
                  <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              {/* ⚡ 测试连接按钮与即时状态反馈 */}
              <div className="pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={isTesting}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/80 rounded-xl transition disabled:opacity-50 shadow-sm"
                  >
                    {isTesting ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    )}
                    <span>{isTesting ? '正在探测连通性...' : '⚡ 测试连接'}</span>
                  </button>
                  <span className="text-[10.5px] text-gray-400">
                    即时探测端点可用性与网络往返延迟 (无需先保存)
                  </span>
                </div>

                {/* 测试结果胶囊卡片 */}
                {testResult && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mt-2.5 p-3 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2.5 shadow-sm ${
                      testResult.success
                        ? 'bg-emerald-50/90 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-rose-50/90 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                    }`}
                  >
                    {testResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold flex items-center gap-2">
                        <span>{testResult.success ? '探测成功：服务可用' : '探测失败：无法连接'}</span>
                        {testResult.latencyMs !== undefined && testResult.latencyMs > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/70 dark:bg-black/40 font-mono text-emerald-700 dark:text-emerald-300 border border-emerald-300/40">
                            {testResult.latencyMs} ms
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] mt-0.5 opacity-90 break-words">
                        {testResult.message}
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* 保存成功状态条 */}
              {savedStatus && (
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-center font-medium text-[11px] flex items-center justify-center gap-1.5 animate-in fade-in">
                  <Shield className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{savedStatus}</span>
                </div>
              )}
            </div>

            {/* 底栏控制区 */}
            <div className="p-4 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex justify-end gap-2.5 shrink-0">
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-xl transition"
              >
                关闭
              </button>
              <button
                onClick={handleSaveConfig}
                className="px-5 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-xl shadow-sm transition flex items-center gap-1.5"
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

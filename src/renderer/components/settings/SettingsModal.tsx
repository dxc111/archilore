// ============================================================================
// Archilore — 综合设置与创作偏好中心 (SettingsModal.tsx)
// 双 Tab 架构：[🤖 模型与服务商] · [✍️ 文本与阅读排版]
// ============================================================================

import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Lock,
  Check,
  X,
  Shield,
  Cpu,
  RefreshCw,
  Zap,
  Globe,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Server,
  Layers,
  Type,
  AlignJustify,
  Indent,
  Scroll,
  Crosshair,
  Focus,
  Plus,
  Trash2,
  Sliders,
  ArrowRight,
  Link2,
  Info,
  CornerDownRight,
  BookOpen,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import {
  useUIStore,
  type LiteraryFontFamily,
  type EditorMaxWidth,
} from '../../stores/ui.store';
import { showToast } from '../../stores/toast.store';
import { useDialog } from '../common/useDialog';
import { AppearancePicker } from '../common/AppearancePicker';
import { WritingSkillsTab } from './WritingSkillsTab';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';

interface ProviderConfigMeta {
  label: string;
  badge: string;
  desc: string;
  defaultUrlPlaceholder: string;
  category: 'official' | 'custom';
}

const PROVIDER_METAS: Record<string, ProviderConfigMeta> = {
  deepseek: {
    label: 'DeepSeek',
    badge: '官方直连 · V3 / R1',
    desc: '官方 API 直连，超高性价比与深度逻辑思维链',
    defaultUrlPlaceholder: 'https://api.deepseek.com',
    category: 'official',
  },
  'zai-coding-cn': {
    label: '智谱 Coding Plan',
    badge: 'open.bigmodel.cn',
    desc: '国内智谱编程套餐，享 1M 极速流式长文本创作',
    defaultUrlPlaceholder: 'https://open.bigmodel.cn/api/coding/paas/v4',
    category: 'official',
  },
  openai: {
    label: 'OpenAI / Codex',
    badge: '官方直连 · GPT-4o',
    desc: '官方标准接口，具备出色的结构化设定执行力',
    defaultUrlPlaceholder: 'https://api.openai.com/v1',
    category: 'official',
  },
  anthropic: {
    label: 'Anthropic Claude',
    badge: 'Claude 3.5 Sonnet',
    desc: '官方直连，行文笔触优美细腻，极富文学感染力',
    defaultUrlPlaceholder: 'https://api.anthropic.com',
    category: 'official',
  },
  google: {
    label: 'Google Gemini',
    badge: 'Gemini 2.5',
    desc: '超大百万 Token 上下文窗口与多模态感知',
    defaultUrlPlaceholder: 'https://generativelanguage.googleapis.com',
    category: 'official',
  },
  openrouter: {
    label: 'OpenRouter',
    badge: '聚合中继网关',
    desc: '免科学上网聚合全球主流前沿大模型',
    defaultUrlPlaceholder: 'https://openrouter.ai/api/v1',
    category: 'official',
  },
  ollama: { label: 'Ollama', badge: '本地模型', desc: '连接本机 Ollama 服务', defaultUrlPlaceholder: 'http://localhost:11434', category: 'custom' },
  groq: { label: 'Groq', badge: '官方直连', desc: '连接 Groq 模型服务', defaultUrlPlaceholder: 'https://api.groq.com/openai/v1', category: 'official' },
  custom: {
    label: '自定义端点 (兼容 OpenAI)',
    badge: 'OneAPI / NewAPI / 本地 Ollama',
    desc: '支持任意兼容 OpenAI 规范的第三方中继代理或本地私有模型',
    defaultUrlPlaceholder: 'https://your-proxy.com/v1 或 http://localhost:11434/v1',
    category: 'custom',
  },
  zai: {
    label: 'Z.AI Coding (Global)',
    badge: 'api.z.ai 国际版',
    desc: 'Z.AI 国际版 Coding Plan 专属端点',
    defaultUrlPlaceholder: 'https://api.z.ai/api/paas/v4',
    category: 'official',
  },
};

type SettingsTab = 'models' | 'typography' | 'skills';

const fieldClassName =
  'field-control h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 text-[13px] leading-[34px] text-zinc-800 outline-none placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100';

export const SettingsModal: React.FC = () => {
  const { isSettingsOpen, settingsProvider, setIsSettingsOpen } = useProjectStore();
  const [activeTab, setActiveTab] = useState<SettingsTab>('models');

  // ==========================================================================
  // Tab 1: 模型与 API 服务商状态
  // ==========================================================================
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
  const [showKeyPassword, setShowKeyPassword] = useState(false);
  const [isAdvancedExpanded, setIsAdvancedExpanded] = useState(false);
  const [savedStatus, setSavedStatus] = useState('');

  // 连通性测试状态
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  // ==========================================================================
  // Tab 2: 文本与排版偏好状态 (来自 UI Store)
  // ==========================================================================
  const {
    fontFamily,
    fontSize,
    lineHeight,
    firstLineIndent,
    paperTheme,
    editorMaxWidth,
    typewriterMode,
    focusMode,
    setFontFamily,
    setFontSize,
    setLineHeight,
    toggleFirstLineIndent,
    setEditorMaxWidth,
    toggleTypewriterMode,
    toggleFocusMode,
  } = useUIStore();

  const closeSettings = () => setIsSettingsOpen(false);
  const dialogRef = useDialog(isSettingsOpen, closeSettings);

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

  const loadProviders = async (provider: string) => {
    try {
      const list = await window.api.byok.getProviders();
      setProviders(list);
      const current = list.find((item) => item.provider === provider);
      setInputBaseUrl(current?.baseUrl || '');
      const def = current?.defaultModel || getDefaultModelForProvider(provider);
      setSelectedModel(def);
      await loadModelsForProvider(provider);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isSettingsOpen) {
      const provider = settingsProvider || selectedProvider;
      setSelectedProvider(provider);
      if (settingsProvider) setActiveTab('models');
      setIsCustomModel(false);
      setCustomModelText('');
      loadProviders(provider);
      setInputKey('');
      setTestResult(null);
    }
  }, [isSettingsOpen, settingsProvider]);

  const handleProviderSelect = async (p: string) => {
    setSelectedProvider(p);
    setIsCustomModel(false);
    setCustomModelText('');
    setTestResult(null);
    setInputKey('');

    const info = providers.find((item) => item.provider === p);
    setInputBaseUrl(info?.baseUrl || '');
    const def = info?.defaultModel || getDefaultModelForProvider(p);
    setSelectedModel(def);
    await loadModelsForProvider(p);
  };

  const handleSyncRemoteModels = async () => {
    setIsSyncing(true);
    try {
      const res = await window.api.byok.fetchRemoteModels(selectedProvider);
      if (res?.success && res?.models && res.models.length > 0) {
        setModels(res.models);
        showToast(`已成功同步并缓存 ${res.models.length} 个最新模型`, 'success');
      } else {
        showToast(res?.message || '未能获取到最新模型列表，已保留预设', 'error');
      }
    } catch (err: unknown) {
      showToast(`同步模型失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const targetModel = isCustomModel ? customModelText.trim() : selectedModel;

  const handleTestConnection = async () => {
    if (!window?.api?.byok?.testConnection) {
      showToast('连通性测试接口未就绪，请重启应用', 'error');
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestResult({ success: false, message: `探测失败: ${msg}` });
      showToast(`测试失败: ${msg}`, 'error');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!window?.api?.byok) {
      showToast('桌面服务未就绪，请重启应用', 'error');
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
      setSavedStatus('已加密存储凭据并保存默认配置');
      showToast(`${PROVIDER_METAS[selectedProvider]?.label || selectedProvider} 配置已保存`, 'success');
      const updated = await window.api.byok.getProviders();
      setProviders(updated);
      setTimeout(() => setSavedStatus(''), 3000);
    } catch (err) {
      showToast(`保存失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };


  const currentMeta = PROVIDER_METAS[selectedProvider] || {
    label: selectedProvider,
    badge: 'API 端点',
    desc: '模型服务商配置',
    defaultUrlPlaceholder: 'https://...',
    category: 'official',
  };

  const officialProviders = Object.entries(PROVIDER_METAS).filter(
    ([_, m]) => m.category === 'official'
  );
  const customProviders = Object.entries(PROVIDER_METAS).filter(
    ([_, m]) => m.category === 'custom'
  );

  const FONTS: Array<{ id: LiteraryFontFamily; label: string; sample: string }> = [
    { id: 'serif', label: '宋体', sample: '思源宋体 · 文雅从容' },
    { id: 'sans', label: '黑体', sample: '苹方黑体 · 现代清晰' },
    { id: 'kaiti', label: '楷体', sample: '霞鹜文楷 · 古雅苍劲' },
    { id: 'fangsong', label: '仿宋', sample: '聚珍仿宋 · 清丽挺拔' },
  ];


  return (
    <AnimatePresence>
      {isSettingsOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSettings();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 select-none"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-dialog-title"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            onClick={(event) => event.stopPropagation()}
            className="dialog-canvas bg-[var(--surface)] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col h-[650px] max-h-[calc(100dvh-48px)] overscroll-contain outline-none"
          >
            {/* 顶栏与 Tab 切换器 */}
            <div className="px-6 py-4 border-b border-zinc-100 dark:border-zinc-800 shrink-0 bg-zinc-50 dark:bg-zinc-900">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 id="settings-dialog-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {activeTab === 'models' ? '模型与密钥' : activeTab === 'skills' ? '写作技法' : '外观与排版'}
                  </h2>
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {activeTab === 'skills'
                      ? '给伴写看的写法参考，按书启用。'
                      : activeTab === 'models'
                      ? '稿件文件在本机。使用云端模型时，这次发送的正文和设定会离开电脑；只有本地模型不离开这台电脑。密钥保存在系统钥匙串里。'
                      : '选择喜欢的配色，再调整正文的阅读习惯。'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="关闭"
                  onClick={closeSettings}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-1.5 rounded-xl transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-3 inline-flex items-center gap-1 bg-zinc-200/70 dark:bg-zinc-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('models')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'models'
                      ? 'bg-white dark:bg-zinc-700 text-accent dark:text-accent-ink shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>模型服务商</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('typography')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'typography'
                      ? 'bg-white dark:bg-zinc-700 text-accent dark:text-accent-ink shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>外观与排版</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('skills')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'skills'
                      ? 'bg-white dark:bg-zinc-700 text-accent dark:text-accent-ink shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>写作技法</span>
                </button>
              </div>
            </div>

            {/* ================================================================
                TAB 1: 模型与服务商配置
            ================================================================ */}
            {activeTab === 'models' && (
              <>
                <div className="flex-1 min-h-0 flex divide-x divide-zinc-100 dark:divide-zinc-800">
                  {/* 左侧服务商导航 */}
                  <div className="w-64 shrink-0 p-3.5 bg-zinc-50/70 dark:bg-zinc-900/50 overflow-y-auto space-y-4 text-xs">
                    <BudgetTierPicker />
                    <div>
                      <div className="px-2 pb-1.5 text-[11px] font-medium text-zinc-400">
                        主流官方直连
                      </div>
                      <div className="space-y-1">
                        {officialProviders.map(([key, meta]) => {
                          const info = providers.find((item) => item.provider === key);
                          const has = info?.hasKey;
                          const isSelected = selectedProvider === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleProviderSelect(key)}
                              className={`w-full px-3 py-2.5 rounded-2xl text-left transition flex items-center justify-between group cursor-pointer ${
                                isSelected
                                  ? 'bg-white dark:bg-zinc-800 text-accent dark:text-accent-ink font-bold shadow-xs border border-accent/30 dark:border-accent/40 ring-1 ring-accent/20'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-zinc-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Cpu className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-accent' : 'text-zinc-400'}`} />
                                <span className="truncate">{meta.label}</span>
                              </div>
                              {has ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-medium shrink-0 flex items-center gap-0.5">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>就绪</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-zinc-400 shrink-0">未配置</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="px-2 pb-1.5 text-[11px] font-medium text-zinc-400">
                        中继与自定义网关
                      </div>
                      <div className="space-y-1">
                        {customProviders.map(([key, meta]) => {
                          const info = providers.find((item) => item.provider === key);
                          const has = info?.hasKey;
                          const isSelected = selectedProvider === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleProviderSelect(key)}
                              className={`w-full px-3 py-2.5 rounded-2xl text-left transition flex items-center justify-between group cursor-pointer ${
                                isSelected
                                  ? 'bg-white dark:bg-zinc-800 text-accent dark:text-accent-ink font-bold shadow-xs border border-accent/30 dark:border-accent/40 ring-1 ring-accent/20'
                                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-zinc-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Server className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-accent' : 'text-zinc-400'}`} />
                                <span className="truncate">{meta.label}</span>
                              </div>
                              {has ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-medium shrink-0 flex items-center gap-0.5">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>就绪</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-zinc-400 shrink-0">未配置</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 右侧核心参数表单 */}
                  <div className="flex-1 p-6 overflow-y-auto space-y-5 bg-[var(--surface)]">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                            {currentMeta.label}
                          </h3>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-accent/10 dark:bg-accent/20 text-accent dark:text-accent-ink font-medium border border-accent/30 dark:border-accent/40">
                            {currentMeta.badge}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                          {currentMeta.desc}
                        </p>
                      </div>
                    </div>

                    {/* API Key 输入框 */}
                    <div className="space-y-1.5">
                      <label htmlFor="provider-api-key" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                        <span>密钥</span>
                        {providers.find((item) => item.provider === selectedProvider)?.hasKey && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> 系统钥匙串已保存
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <input
                          id="provider-api-key"
                          name="provider-api-key"
                          type={showKeyPassword ? 'text' : 'password'}
                          value={inputKey}
                          onChange={(e) => setInputKey(e.target.value)}
                          autoComplete="off"
                          spellCheck={false}
                          placeholder={
                            providers.find((item) => item.provider === selectedProvider)?.hasKey
                              ? '已保存，填写后覆盖'
                              : 'sk-…'
                          }
                          className={`${fieldClassName} pl-3 pr-10 font-mono`}
                        />
                        <button
                          type="button"
                          aria-label={showKeyPassword ? '隐藏密钥' : '显示密钥'}
                          onClick={() => setShowKeyPassword(!showKeyPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                        >
                          {showKeyPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* 默认模型选择 */}
                    <div className="space-y-1.5">
                      <div className="flex min-h-5 items-center justify-between gap-3">
                        <label htmlFor="provider-default-model" className="text-xs font-semibold leading-none text-zinc-700 dark:text-zinc-300">
                          默认模型
                        </label>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsCustomModel(!isCustomModel)}
                            className="inline-flex h-5 items-center text-[11px] font-medium leading-none text-accent hover:text-accent-ink dark:text-accent-ink dark:hover:text-accent-ink cursor-pointer"
                          >
                            {isCustomModel ? '选择官方预设' : '手动输入模型名'}
                          </button>
                          <span className="h-3 w-px bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />
                          <button
                            type="button"
                            onClick={handleSyncRemoteModels}
                            disabled={isSyncing}
                            className="inline-flex h-5 items-center gap-1 text-[11px] font-medium leading-none text-zinc-500 hover:text-accent dark:hover:text-accent-ink disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-accent' : ''}`} />
                            <span>同步最新</span>
                          </button>
                        </div>
                      </div>

                      {isCustomModel ? (
                        <input
                          id="provider-default-model"
                          type="text"
                          value={customModelText}
                          onChange={(e) => setCustomModelText(e.target.value)}
                          placeholder="例如 deepseek-ai/DeepSeek-V3"
                          className={`${fieldClassName} px-3 font-mono`}
                        />
                      ) : (
                        <div className="relative">
                          <select
                            id="provider-default-model"
                            value={selectedModel}
                            onChange={(e) => setSelectedModel(e.target.value)}
                            className={`${fieldClassName} cursor-pointer pl-3 pr-8`}
                          >
                            {selectedModel && !models.some((m) => m.id === selectedModel) && <option value={selectedModel}>{selectedModel} (当前已选)</option>}
                            {models.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.id})
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                        </div>
                      )}
                    </div>

                    {/* 高级端点设置 */}
                    <div className="!mt-3 border-t border-zinc-200/80 pt-3 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setIsAdvancedExpanded(!isAdvancedExpanded)}
                        className="flex min-h-7 w-full items-center gap-1.5 text-left text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
                        aria-expanded={isAdvancedExpanded}
                      >
                        <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform ${isAdvancedExpanded ? 'rotate-90' : ''}`} />
                        <span className="leading-none">接口地址</span>
                      </button>

                      {isAdvancedExpanded && (
                        <div className="mt-2">
                          <input
                            type="text"
                            value={inputBaseUrl}
                            onChange={(e) => {
                              setInputBaseUrl(e.target.value);
                              setTestResult(null);
                            }}
                            placeholder={currentMeta.defaultUrlPlaceholder}
                            aria-label="接口地址"
                            className={`${fieldClassName} px-3 font-mono`}
                          />
                        </div>
                      )}
                    </div>

                    {/* 连通性测试与结果 */}
                    <div className="pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleTestConnection}
                          disabled={isTesting}
                          className="btn-secondary inline-flex h-8 shrink-0 items-center gap-1.5 px-3 text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          {isTesting ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Zap className="w-3.5 h-3.5" />
                          )}
                          <span>{isTesting ? '正在探测连通性...' : '测试连接'}</span>
                        </button>
                        <span className="text-[11px] leading-4 text-zinc-400">
                          即时向端点发送轻量探针，无需先保存即可验证
                        </span>
                      </div>

                      {testResult && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`mt-2.5 p-3 rounded-2xl border text-[11px] leading-relaxed flex items-start gap-2.5 shadow-xs ${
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
                              <span>{testResult.success ? '探测成功：端点可用' : '探测失败：无法连通'}</span>
                              {testResult.latencyMs !== undefined && testResult.latencyMs > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-black/40 font-mono text-emerald-700 dark:text-emerald-300 border border-emerald-300/40">
                                  延迟: {testResult.latencyMs} ms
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
                  </div>
                </div>

                {/* 底栏 */}
                <div className="px-6 py-3 bg-zinc-50/80 dark:bg-zinc-800/40 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
                  <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-500" />
                    <span>密钥受操作系统级安全硬件隔离，任何情况下绝不上载第三方</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    className="btn-primary px-5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>保存当前服务商配置</span>
                  </button>
                </div>
              </>
            )}

            {/* ================================================================
                TAB 2: 文本与排版偏好设置
            ================================================================ */}
            {activeTab === 'skills' && <WritingSkillsTab />}

            {activeTab === 'typography' && (
              <>
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[var(--surface)] text-xs">
                  <AppearancePicker />
                  {/* 字体选择 */}
                  <div>
                    <label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2 flex items-center gap-1.5">
                      <Type className="w-4 h-4 text-accent" />
                      <span>正文字体</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {FONTS.map((f) => {
                        const isActive = fontFamily === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFontFamily(f.id)}
                            className={`p-3 rounded-2xl text-left border transition cursor-pointer flex flex-col justify-between ${
                              isActive
                                ? 'bg-accent/10 border-accent text-accent dark:text-accent-ink shadow-xs'
                                : 'bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/80 dark:border-zinc-700/80 hover:border-zinc-300'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm">{f.label}</span>
                              {isActive && <Check className="w-3.5 h-3.5 text-accent" />}
                            </div>
                            <span className="text-[10px] text-zinc-400 mt-1">{f.sample}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 字号与行距 */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-zinc-100 dark:border-zinc-800 pt-5">
                    {/* 字号 */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        默认字号
                      </label>
                      <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-800 p-1 rounded-xl border border-zinc-200 dark:border-zinc-700">
                        <button
                          type="button"
                          onClick={() => setFontSize(fontSize - 1)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg font-bold text-zinc-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 cursor-pointer"
                        >
                          A-
                        </button>
                        <span className="flex-1 text-center font-mono font-bold text-sm text-zinc-900 dark:text-zinc-100">
                          {fontSize} px
                        </span>
                        <button
                          type="button"
                          onClick={() => setFontSize(fontSize + 1)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg font-bold text-zinc-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700 cursor-pointer"
                        >
                          A+
                        </button>
                      </div>
                    </div>

                    {/* 行高 */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        行间距比例
                      </label>
                      <div className="grid grid-cols-3 gap-1 bg-zinc-50 dark:bg-zinc-800 p-1 rounded-xl border border-zinc-200 dark:border-zinc-700">
                        {[
                          { val: 1.65, label: '紧凑 1.65' },
                          { val: 1.95, label: '舒适 1.95' },
                          { val: 2.25, label: '宽松 2.25' },
                        ].map((h) => (
                          <button
                            key={h.val}
                            type="button"
                            onClick={() => setLineHeight(h.val)}
                            className={`py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                              Math.abs(lineHeight - h.val) < 0.05
                                ? 'bg-white dark:bg-zinc-700 text-accent dark:text-accent-ink shadow-xs'
                                : 'text-zinc-600 dark:text-zinc-400'
                            }`}
                          >
                            {h.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 缩进开关 */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        段落首行缩进
                      </label>
                      <button
                        type="button"
                        onClick={toggleFirstLineIndent}
                        className={`w-full py-2 px-3 rounded-xl border flex items-center justify-between cursor-pointer transition ${
                          firstLineIndent
                            ? 'bg-accent/10 border-accent/40 text-accent dark:text-accent-ink'
                            : 'bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-500'
                        }`}
                      >
                        <span className="font-medium text-xs">
                          {firstLineIndent ? '开启 (缩进 2 字符)' : '关闭 (顶格对齐)'}
                        </span>
                        <Indent className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* 排版效果即时预览卡片 */}
                  <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5">
                    <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2 block">
                      看看正文效果
                    </label>
                    <div
                      className={`p-5 rounded-2xl border transition-all ${
                        fontFamily === 'serif'
                          ? 'font-literary-serif'
                          : fontFamily === 'kaiti'
                          ? 'font-literary-kaiti'
                          : fontFamily === 'fangsong'
                          ? 'font-literary-fangsong'
                          : 'font-literary-sans'
                      } ${paperTheme === 'paper' ? 'theme-paper' : paperTheme === 'eyecare' ? 'theme-eyecare' : paperTheme === 'night' ? 'theme-night' : 'bg-zinc-50 dark:bg-zinc-800/40 text-zinc-800 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700'}`}
                      style={{
                        fontSize: `${fontSize}px`,
                        background: "var(--content)",
                        color: "var(--label)",
                        lineHeight: lineHeight,
                      }}
                    >
                      <p style={{ textIndent: firstLineIndent ? '2em' : '0' }}>
                        夜幕低垂，整座雾港沉浸在冰冷的机械轰鸣之中。林澈拉紧了风衣领口，掌心那枚散发着微弱幽蓝冷光的齿轮纹章隐隐作痛——这是他在这个崩坏世界中，唯一能证明自己曾经存在过的信物。
                      </p>
                    </div>
                  </div>
                </div>

                {/* 排版常驻底栏 */}
                <div className="px-6 py-3 bg-zinc-50/80 dark:bg-zinc-800/40 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>立即生效，自动保存。</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    className="btn-primary px-5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    完成
                  </button>
                </div>
              </>
            )}


          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

/** 每轮带给模型的材料上限：节省 16K / 标准 48K / 充分（按模型窗口）。 */
const BudgetTierPicker: React.FC = () => {
  const [tier, setTier] = useState<'lean' | 'standard' | 'full'>('standard');
  useEffect(() => {
    window.api.appSettings
      .get<string>('ai.budgetTier')
      .then((value) => {
        if (value === 'lean' || value === 'full' || value === 'standard') setTier(value);
      })
      .catch(() => undefined);
  }, []);
  const choose = (value: 'lean' | 'standard' | 'full') => {
    setTier(value);
    window.api.appSettings.set('ai.budgetTier', value).catch(() => showToast('预算档没有保存，请重试', 'error'));
  };
  return (
    <div>
      <div className="px-2 pb-1.5 text-[11px] font-medium text-zinc-400">每轮带给模型的材料</div>
      <div className="grid grid-cols-3 gap-1 px-1">
        {([['lean', '节省'], ['standard', '标准'], ['full', '充分']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => choose(value)}
            className={`h-7 rounded-lg text-[11px] ${tier === value ? 'bg-white dark:bg-zinc-800 text-accent shadow-xs' : 'text-zinc-500 hover:bg-white/60 dark:hover:bg-zinc-800/60'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="px-2 pt-1 text-[10px] text-zinc-400 leading-relaxed">
        {tier === 'lean' ? '最多约 16K token，费用最低。' : tier === 'full' ? '按模型窗口尽量多带，费用更高。' : '最多约 48K token。'}
      </p>
    </div>
  );
};


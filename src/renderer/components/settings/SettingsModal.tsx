// ============================================================================
// Archilore — 设置：模型与密钥、外观与排版、写作技法 (SettingsModal.tsx)
// ============================================================================

import React, { useEffect, useState } from 'react';
import {
  Lock,
  Check,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Eye,
  EyeOff,
  Indent,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import {
  useUIStore,
  type LiteraryFontFamily,
} from '../../stores/ui.store';
import { showError, showToast } from '../../stores/toast.store';
import { AppearancePicker } from '../common/AppearancePicker';
import { WritingSkillsTab } from './WritingSkillsTab';
import { JobPromptsTab } from './JobPromptsTab';
import { Button, Dialog, IconButton, SectionTitle, Tabs, Tag, Notice } from '../ui';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  type ModelMeta,
} from '@shared/models';

interface ProviderConfigMeta {
  label: string;
  desc: string;
  defaultUrlPlaceholder: string;
  category: 'official' | 'custom';
}

const PROVIDER_METAS: Record<string, ProviderConfigMeta> = {
  deepseek: {
    label: 'DeepSeek',
    desc: '连接 DeepSeek 官方接口。',
    defaultUrlPlaceholder: 'https://api.deepseek.com',
    category: 'official',
  },
  'zai-coding-cn': {
    label: '智谱 Coding Plan',
    desc: '使用智谱 Coding Plan 套餐的密钥，走国内端点。',
    defaultUrlPlaceholder: 'https://open.bigmodel.cn/api/coding/paas/v4',
    category: 'official',
  },
  openai: {
    label: 'OpenAI / Codex',
    desc: '连接 OpenAI 官方接口。',
    defaultUrlPlaceholder: 'https://api.openai.com/v1',
    category: 'official',
  },
  anthropic: {
    label: 'Anthropic Claude',
    desc: '连接 Anthropic 官方接口，使用 Claude 模型。',
    defaultUrlPlaceholder: 'https://api.anthropic.com',
    category: 'official',
  },
  google: {
    label: 'Google Gemini',
    desc: '连接 Google Gemini 官方接口。',
    defaultUrlPlaceholder: 'https://generativelanguage.googleapis.com',
    category: 'official',
  },
  openrouter: {
    label: 'OpenRouter',
    desc: '通过 OpenRouter 使用多家厂商的模型。',
    defaultUrlPlaceholder: 'https://openrouter.ai/api/v1',
    category: 'official',
  },
  ollama: { label: 'Ollama', desc: '使用本机 Ollama 里的模型。', defaultUrlPlaceholder: 'http://localhost:11434', category: 'custom' },
  groq: { label: 'Groq', desc: '连接 Groq 官方接口。', defaultUrlPlaceholder: 'https://api.groq.com/openai/v1', category: 'official' },
  custom: {
    label: '自定义端点',
    desc: '兼容 OpenAI 接口的服务，如 OneAPI、NewAPI 或本地模型。',
    defaultUrlPlaceholder: 'https://your-proxy.com/v1 或 http://localhost:11434/v1',
    category: 'custom',
  },
  zai: {
    label: 'Z.AI Coding Plan',
    desc: '使用 Z.AI Coding Plan 套餐的密钥，走国际端点。',
    defaultUrlPlaceholder: 'https://api.z.ai/api/paas/v4',
    category: 'official',
  },
};

type SettingsTab = 'models' | 'typography' | 'skills' | 'jobs';

export const SettingsModal: React.FC = () => {
  const { isSettingsOpen, settingsProvider, setIsSettingsOpen } = useProjectStore();
  const [activeTab, setActiveTab] = useState<SettingsTab>('models');

  // ==========================================================================
  // 模型与密钥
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
  // 外观与排版（来自 UI Store）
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
        showToast(`已更新模型列表，共 ${res.models.length} 个`, 'success');
      } else {
        showError('刷新模型列表', res?.message || '没有取到模型，仍用原来的列表');
      }
    } catch (err: unknown) {
      showError('刷新模型列表', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const targetModel = isCustomModel ? customModelText.trim() : selectedModel;

  const handleTestConnection = async () => {
    if (!window?.api?.byok?.testConnection) {
      showError('测试连接', '请重启应用后再试');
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
      setTestResult({ success: false, message: msg });
      showError('测试连接', err);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!window?.api?.byok) {
      showError('保存', '请重启应用后再试');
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
      setSavedStatus('已保存');
      showToast(`已保存 ${PROVIDER_METAS[selectedProvider]?.label || selectedProvider} 的设置`, 'success');
      const updated = await window.api.byok.getProviders();
      setProviders(updated);
      setTimeout(() => setSavedStatus(''), 3000);
    } catch (err) {
      showError('保存', err);
    }
  };


  const currentMeta = PROVIDER_METAS[selectedProvider] || {
    label: selectedProvider,
    desc: '',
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
    { id: 'serif', label: '宋体', sample: '纸书常用' },
    { id: 'sans', label: '黑体', sample: '屏幕上清晰' },
    { id: 'kaiti', label: '楷体', sample: '带手写感' },
    { id: 'fangsong', label: '仿宋', sample: '字形清瘦' },
  ];


  const renderProviderRow = (key: string, meta: ProviderConfigMeta) => {
    const info = providers.find((item) => item.provider === key);
    const has = info?.hasKey;
    const isSelected = selectedProvider === key;
    return (
      <button
        key={key}
        type="button"
        aria-current={isSelected ? 'true' : undefined}
        onClick={() => handleProviderSelect(key)}
        className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer ${
          isSelected
            ? 'bg-[var(--selection)] text-[var(--label)] font-medium shadow-raised'
            : 'text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)]'
        }`}
      >
        <span className="min-w-0 truncate">{meta.label}</span>
        {has ? (
          <Tag tone="success" className="shrink-0">
            <Check />
            <span>就绪</span>
          </Tag>
        ) : (
          <span className="shrink-0 text-[11px] text-[var(--label-tertiary)]">未配置</span>
        )}
      </button>
    );
  };

  const savedKey = providers.find((item) => item.provider === selectedProvider)?.hasKey;

  const segmentClass = (active: boolean) =>
    `rounded-sm text-[12px] font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--selection)] text-[var(--label)] shadow-raised'
        : 'text-[var(--label-secondary)] hover:text-[var(--label)]'
    }`;

  return (
    <Dialog
      open={isSettingsOpen}
      onClose={closeSettings}
      size="xl"
      layer="top"
      padded={false}
      className="h-[650px] overscroll-contain select-none"
      title={
        activeTab === 'models'
          ? '模型与密钥'
          : activeTab === 'skills'
          ? '写作技法'
          : activeTab === 'jobs'
          ? '任务说明与模型槽'
          : '外观与排版'
      }
      description={
        activeTab === 'skills'
          ? '给伴写看的写法参考，按书启用。'
          : activeTab === 'jobs'
          ? '配置写作、审校、整理三个模型槽，按书查看或改写各项任务说明。'
          : activeTab === 'models'
          ? '用云端模型时，这次发送的正文和设定会离开电脑；本地模型不会。'
          : '配色，以及正文的字体、字号和行距。'
      }
      footerAlign="between"
      footer={
        activeTab === 'models' ? (
          <>
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-[var(--label-tertiary)]">
              <span>密钥存在系统钥匙串里，不写进作品库。</span>
            </div>
            <Button variant="primary" onClick={handleSaveConfig}>
              <Lock />
              <span>保存当前服务商配置</span>
            </Button>
          </>
        ) : activeTab === 'typography' ? (
          <>
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-[var(--label-tertiary)]">
              <span>改动立即生效。</span>
            </div>
            <Button variant="primary" onClick={() => setIsSettingsOpen(false)}>
              完成
            </Button>
          </>
        ) : undefined
      }
    >
      {/* 分类标签页 */}
      <div className="shrink-0 px-8 pt-5">
        <Tabs
          label="设置分类"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'models', label: '模型与密钥' },
            { id: 'typography', label: '外观与排版' },
            { id: 'skills', label: '写作技法' },
            { id: 'jobs', label: '任务与模型槽' },
          ]}
        />
      </div>

      {/* ================================================================
          模型与密钥
      ================================================================ */}
      {activeTab === 'models' && (
        <div className="flex-1 min-h-0 flex gap-2 px-6 pt-4 pb-4">
          {/* 左侧服务商导航 */}
          <div className="w-60 shrink-0 overflow-y-auto rounded-lg bg-[var(--fill-quaternary)] p-2.5 space-y-5">
            <BudgetTierPicker />
            <div>
              <div className="ui-eyebrow px-2.5 pb-2">
                官方接口
              </div>
              <div className="space-y-0.5">
                {officialProviders.map(([key, meta]) => renderProviderRow(key, meta))}
              </div>
            </div>

            <div>
              <div className="ui-eyebrow px-2.5 pb-2">
                本地与自定义
              </div>
              <div className="space-y-0.5">
                {customProviders.map(([key, meta]) => renderProviderRow(key, meta))}
              </div>
            </div>
          </div>

          {/* 右侧核心参数表单 */}
          <div className="flex-1 min-w-0 overflow-y-auto px-6 py-2 space-y-6">
            <div>
              <h3 className="font-display text-[18px] font-semibold tracking-[0.02em] text-[var(--label)]">
                {currentMeta.label}
              </h3>
              {currentMeta.desc && (
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--label-secondary)]">
                  {currentMeta.desc}
                </p>
              )}
            </div>

            {/* API Key 输入框 */}
            <div className="ui-field">
              <label htmlFor="provider-api-key" className="ui-label flex items-center justify-between gap-3">
                <span>密钥</span>
                {savedKey && (
                  <span className="flex items-center gap-1 text-[11px] font-normal text-[var(--success-ink)]">
                    <CheckCircle2 className="w-3 h-3" /> 已存入钥匙串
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
                  placeholder={savedKey ? '已保存，填写后覆盖' : 'sk-…'}
                  className="ui-input ui-input--mono pr-11"
                />
                <IconButton
                  size="sm"
                  label={showKeyPassword ? '隐藏密钥' : '显示密钥'}
                  onClick={() => setShowKeyPassword(!showKeyPassword)}
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                >
                  {showKeyPassword ? <EyeOff /> : <Eye />}
                </IconButton>
              </div>
            </div>

            {/* 默认模型选择 */}
            <div className="ui-field">
              <div className="flex min-h-5 items-center justify-between gap-3">
                <label htmlFor="provider-default-model" className="ui-label">
                  默认模型
                </label>
                <div className="flex shrink-0 items-center gap-3">
                  <Button variant="link" size="sm" onClick={() => setIsCustomModel(!isCustomModel)}>
                    {isCustomModel ? '从列表选择' : '手动输入'}
                  </Button>
                  <span className="h-3 w-px bg-[var(--separator)]" aria-hidden="true" />
                  <Button
                    variant="link"
                    size="sm"
                    onClick={handleSyncRemoteModels}
                    disabled={isSyncing}
                    className="!text-[var(--label-secondary)] hover:!text-accent-ink"
                  >
                    <RefreshCw className={isSyncing ? 'animate-spin text-accent' : ''} />
                    <span>刷新列表</span>
                  </Button>
                </div>
              </div>

              {isCustomModel ? (
                <input
                  id="provider-default-model"
                  type="text"
                  value={customModelText}
                  onChange={(e) => setCustomModelText(e.target.value)}
                  placeholder="例如 deepseek-ai/DeepSeek-V3"
                  className="ui-input ui-input--mono"
                />
              ) : (
                <select
                  id="provider-default-model"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="ui-select"
                >
                  {selectedModel && !models.some((m) => m.id === selectedModel) && <option value={selectedModel}>{selectedModel}（当前）</option>}
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.id})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* 高级端点设置 */}
            <div>
              <button
                type="button"
                onClick={() => setIsAdvancedExpanded(!isAdvancedExpanded)}
                className="-ml-1 flex min-h-7 items-center gap-1.5 rounded-sm px-1 text-left text-xs font-medium text-[var(--label-secondary)] hover:text-[var(--label)] cursor-pointer"
                aria-expanded={isAdvancedExpanded}
              >
                <ChevronRight className={`h-3.5 w-3.5 shrink-0 text-[var(--label-tertiary)] transition-transform ${isAdvancedExpanded ? 'rotate-90' : ''}`} />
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
                    className="ui-input ui-input--mono"
                  />
                </div>
              )}
            </div>

            {/* 连通性测试与结果 */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  onClick={handleTestConnection}
                  disabled={isTesting}
                  className="shrink-0"
                >
                  {isTesting && <RefreshCw className="animate-spin" />}
                  <span>{isTesting ? '正在测试…' : '测试连接'}</span>
                </Button>
                <span className="text-[11px] leading-4 text-[var(--label-tertiary)]">
                  发一条很短的请求，不用先保存。
                </span>
              </div>

              {testResult && (
                <Notice
                  tone={testResult.success ? 'success' : 'danger'}
                  icon={testResult.success ? <CheckCircle2 /> : <AlertTriangle />}
                >
                  <div className="font-semibold flex flex-wrap items-center gap-2">
                    <span>{testResult.success ? '连接正常' : '无法连接'}</span>
                    {testResult.latencyMs !== undefined && testResult.latencyMs > 0 && (
                      <span className="text-[11px] font-normal tabular-nums opacity-80">
                        用时 {testResult.latencyMs.toLocaleString('zh-CN')} ms
                      </span>
                    )}
                  </div>
                  <div className="text-xs mt-0.5 opacity-90 break-words">
                    {testResult.message}
                  </div>
                </Notice>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          写作技法 / 外观与排版
      ================================================================ */}
      {activeTab === 'skills' && <WritingSkillsTab />}
      {activeTab === 'jobs' && <JobPromptsTab />}

      {activeTab === 'typography' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-8 pt-6 pb-4 space-y-8 text-xs">
          <AppearancePicker />
          {/* 字体选择 */}
          <div className="space-y-3">
            <SectionTitle as="h3">正文字体</SectionTitle>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {FONTS.map((f) => {
                const isActive = fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setFontFamily(f.id)}
                    className={`p-3 rounded-lg text-left transition-colors cursor-pointer flex flex-col justify-between ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-accent-ink shadow-[inset_0_0_0_1.5px_rgb(var(--accent-rgb)/0.55)]'
                        : 'bg-[var(--fill-quaternary)] text-[var(--label)] hover:bg-[var(--fill-tertiary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{f.label}</span>
                      {isActive && <Check className="w-3.5 h-3.5 text-accent" />}
                    </div>
                    <span className="text-[11px] text-[var(--label-tertiary)] mt-1">{f.sample}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 字号与行距 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {/* 字号 */}
            <div className="ui-field">
              <span className="ui-label">
                字号
              </span>
              <div className="flex items-center gap-2 rounded-md bg-[var(--fill-quaternary)] p-1">
                <button
                  type="button"
                  onClick={() => setFontSize(fontSize - 1)}
                  className="ui-icon-btn ui-icon-btn--sm font-semibold text-[12px] !text-[var(--label-secondary)] hover:!text-[var(--label)]"
                >
                  A-
                </button>
                <span className="flex-1 text-center font-mono font-semibold text-sm tabular-nums text-[var(--label)]">
                  {fontSize} px
                </span>
                <button
                  type="button"
                  onClick={() => setFontSize(fontSize + 1)}
                  className="ui-icon-btn ui-icon-btn--sm font-semibold text-[12px] !text-[var(--label-secondary)] hover:!text-[var(--label)]"
                >
                  A+
                </button>
              </div>
            </div>

            {/* 行高 */}
            <div className="ui-field">
              <span className="ui-label">
                行距
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-md bg-[var(--fill-quaternary)] p-1">
                {[
                  { val: 1.65, label: '紧凑 1.65' },
                  { val: 1.95, label: '舒适 1.95' },
                  { val: 2.25, label: '宽松 2.25' },
                ].map((h) => (
                  <button
                    key={h.val}
                    type="button"
                    aria-pressed={Math.abs(lineHeight - h.val) < 0.05}
                    onClick={() => setLineHeight(h.val)}
                    className={`h-7 ${segmentClass(Math.abs(lineHeight - h.val) < 0.05)}`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 缩进开关 */}
            <div className="ui-field">
              <span className="ui-label">
                首行缩进
              </span>
              <button
                type="button"
                aria-pressed={firstLineIndent}
                onClick={toggleFirstLineIndent}
                className={`w-full h-9 px-3 rounded-md flex items-center justify-between cursor-pointer transition-colors ${
                  firstLineIndent
                    ? 'bg-[var(--accent-soft)] text-accent-ink'
                    : 'bg-[var(--fill-quaternary)] text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)]'
                }`}
              >
                <span className="font-medium text-xs">
                  {firstLineIndent ? '缩进两字' : '顶格'}
                </span>
                <Indent className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 排版效果即时预览卡片 */}
          <div className="space-y-3">
            <SectionTitle as="h3">预览</SectionTitle>
            <div
              className={`p-6 rounded-lg shadow-[inset_0_0_0_1px_var(--separator)] transition-colors ${
                fontFamily === 'serif'
                  ? 'font-literary-serif'
                  : fontFamily === 'kaiti'
                  ? 'font-literary-kaiti'
                  : fontFamily === 'fangsong'
                  ? 'font-literary-fangsong'
                  : 'font-literary-sans'
              } ${paperTheme === 'paper' ? 'theme-paper' : paperTheme === 'eyecare' ? 'theme-eyecare' : paperTheme === 'night' ? 'theme-night' : ''}`}
              style={{
                fontSize: `${fontSize}px`,
                background: "var(--content)",
                color: "var(--label)",
                lineHeight: lineHeight,
              }}
            >
              <p style={{ textIndent: firstLineIndent ? '2em' : '0' }}>
                雨停的时候，林澈已经在码头等了一个钟头。他把信折好塞回外套口袋，过一会儿又掏出来看，邮戳是三天前的。远处的渡船亮着灯，正慢慢靠岸。
              </p>
            </div>
          </div>
        </div>
      )}
    </Dialog>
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
    window.api.appSettings.set('ai.budgetTier', value).catch((err: unknown) => showError('保存', err));
  };
  return (
    <div>
      <div className="ui-eyebrow px-2.5 pb-2">每轮带给模型的材料</div>
      <div className="grid grid-cols-3 gap-1 rounded-md bg-[var(--fill-tertiary)] p-0.5">
        {([['lean', '节省'], ['standard', '标准'], ['full', '充分']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={tier === value}
            onClick={() => choose(value)}
            className={`h-7 rounded-sm text-[12px] transition-colors cursor-pointer ${
              tier === value
                ? 'bg-[var(--selection)] text-[var(--label)] font-medium shadow-raised'
                : 'text-[var(--label-secondary)] hover:text-[var(--label)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="px-2.5 pt-2 text-[11px] text-[var(--label-tertiary)] leading-relaxed">
        {tier === 'lean' ? '带得少，费用最低。' : tier === 'full' ? '按模型窗口尽量多带，费用更高。' : '多数时候够用。'}
      </p>
    </div>
  );
};

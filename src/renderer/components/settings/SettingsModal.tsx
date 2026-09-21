// ============================================================================
// Archilore — 综合设置与创作偏好中心 (SettingsModal.tsx)
// 多 Tab 架构：[🤖 模型与服务商] · [✍️ 文本与阅读排版] · [🎭 作品文风档案]
// ============================================================================

import React, { useEffect, useState, useMemo } from 'react';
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
  BookOpen,
  Plus,
  Trash2,
  Sliders,
  ArrowRight,
  Link2,
  Info,
  CornerDownRight,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import {
  useUIStore,
  type LiteraryFontFamily,
  type PaperTheme,
  type EditorMaxWidth,
} from '../../stores/ui.store';
import { showToast } from '../../stores/toast.store';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';
import { STYLE_PRESETS, type StylePresetMeta } from '@shared/style-presets';
import type { WritingStyleProfile } from '@shared/types/index.js';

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
    defaultUrlPlaceholder: 'https://open.bigmodel.cn/api/paas/v4',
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

type SettingsTab = 'models' | 'typography' | 'writing-style';

export const SettingsModal: React.FC = () => {
  const { isSettingsOpen, setIsSettingsOpen, currentProject, updateProject } = useProjectStore();
  const { workspaces, activeWorkspaceId, updateWorkspace } = useWorkspaceStore();
  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0],
    [workspaces, activeWorkspaceId]
  );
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
    setPaperTheme,
    setEditorMaxWidth,
    toggleTypewriterMode,
    toggleFocusMode,
  } = useUIStore();

  // ==========================================================================
  // Tab 3: 三级文风架构状态与法则 (全局应用整体 -> 宇宙空间 -> 作品专属)
  // ==========================================================================
  type StyleTier = 'global' | 'workspace' | 'project';
  const [styleTier, setStyleTier] = useState<StyleTier>('global');

  const DEFAULT_GLOBAL_STYLE: WritingStyleProfile = {
    pov: 'third_limited',
    tone: '爽快果断，强冲突，情节张力充沛',
    cadence: 'short_impact',
    deAiRigor: 'strict',
    bannedClichés: [
      '嘴角勾起一抹弧度',
      '深吸一口气',
      '眼神中闪过一丝复杂',
      '天地为之一滞',
      '倒吸一口凉气',
    ],
    customStylePrompt: '',
  };

  // 全局层
  const [globalProfile, setGlobalProfile] = useState<WritingStyleProfile>(DEFAULT_GLOBAL_STYLE);

  // 宇宙世界观层
  const [workspaceInherit, setWorkspaceInherit] = useState<boolean>(true);
  const [workspaceProfile, setWorkspaceProfile] = useState<Partial<WritingStyleProfile>>({
    pov: 'third_limited',
    tone: '',
    cadence: 'short_impact',
    deAiRigor: 'strict',
    customStylePrompt: '',
  });
  const [workspaceBannedClichés, setWorkspaceBannedClichés] = useState<string[]>([]);

  // 作品专属层
  const [projectInherit, setProjectInherit] = useState<boolean>(true);
  const [projectProfile, setProjectProfile] = useState<Partial<WritingStyleProfile>>({
    pov: 'third_limited',
    tone: '',
    cadence: 'short_impact',
    deAiRigor: 'strict',
    customStylePrompt: '',
  });
  const [projectBannedClichés, setProjectBannedClichés] = useState<string[]>([]);

  const [newBannedCliché, setNewBannedCliché] = useState('');
  const [isSavingStyle, setIsSavingStyle] = useState(false);
  const [isAdvancedStyleOpen, setIsAdvancedStyleOpen] = useState(false);
  const [showInheritedBanned, setShowInheritedBanned] = useState(false);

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

  // 当打开设置或当前作品/宇宙切换时，从数据库与存储中同步三级文风设定
  useEffect(() => {
    if (!isSettingsOpen) return;

    if (currentProject) {
      setStyleTier('project');
    } else {
      setStyleTier('global');
    }

    // 1. 同步全局默认
    const loadGlobal = async () => {
      try {
        let loaded: WritingStyleProfile | null = null;
        if (window?.api?.appSettings?.get) {
          loaded = await window.api.appSettings.get<WritingStyleProfile>('global_writing_style');
        }
        if (!loaded) {
          const raw = localStorage.getItem('archilore_global_writing_style');
          if (raw) loaded = JSON.parse(raw);
        }
        if (loaded) {
          setGlobalProfile({
            ...DEFAULT_GLOBAL_STYLE,
            ...loaded,
            bannedClichés: Array.isArray(loaded.bannedClichés)
              ? loaded.bannedClichés
              : DEFAULT_GLOBAL_STYLE.bannedClichés,
          });
        }
      } catch (err) {
        console.error('Failed to load global writing style:', err);
      }
    };
    loadGlobal();

    // 2. 同步宇宙世界观层
    if (activeWorkspace) {
      try {
        const s =
          typeof activeWorkspace.settings === 'string'
            ? JSON.parse(activeWorkspace.settings || '{}')
            : activeWorkspace.settings || {};
        const wsStyle = s.writingStyle as WritingStyleProfile | undefined;
        if (wsStyle) {
          setWorkspaceInherit(wsStyle.inherit !== false && !wsStyle.pov);
          setWorkspaceProfile({
            pov: wsStyle.pov || 'third_limited',
            tone: wsStyle.tone || '',
            cadence: wsStyle.cadence || 'short_impact',
            deAiRigor: wsStyle.deAiRigor || 'strict',
            customStylePrompt: wsStyle.customStylePrompt || '',
          });
          setWorkspaceBannedClichés(
            Array.isArray(wsStyle.bannedClichés) ? wsStyle.bannedClichés : []
          );
        } else {
          setWorkspaceInherit(true);
          setWorkspaceBannedClichés([]);
        }
      } catch {
        setWorkspaceInherit(true);
      }
    }

    // 3. 同步作品专属层
    if (currentProject) {
      try {
        const s =
          typeof currentProject.settings === 'string'
            ? JSON.parse(currentProject.settings || '{}')
            : currentProject.settings || {};
        const pStyle = s.writingStyle as WritingStyleProfile | undefined;
        if (pStyle) {
          setProjectInherit(pStyle.inherit !== false && !pStyle.pov);
          setProjectProfile({
            pov: pStyle.pov || 'third_limited',
            tone: pStyle.tone || '',
            cadence: pStyle.cadence || 'short_impact',
            deAiRigor: pStyle.deAiRigor || 'strict',
            customStylePrompt: pStyle.customStylePrompt || '',
          });
          setProjectBannedClichés(
            Array.isArray(pStyle.bannedClichés) ? pStyle.bannedClichés : []
          );
        } else {
          setProjectInherit(true);
          setProjectBannedClichés([]);
        }
      } catch {
        setProjectInherit(true);
      }
    }
  }, [isSettingsOpen, currentProject?.id, activeWorkspace?.id]);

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
      setTestResult(null);
    }
  }, [isSettingsOpen]);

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
    } catch (err: any) {
      showToast(`同步模型失败: ${err?.message || err}`, 'error');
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
    } catch (err: any) {
      const msg = err?.message || String(err);
      setTestResult({ success: false, message: `探测失败: ${msg}` });
      showToast(`测试失败: ${msg}`, 'error');
    } finally {
      setIsTesting(false);
    }
  };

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
      setSavedStatus('已加密存储凭据并保存默认配置');
      showToast(`${PROVIDER_METAS[selectedProvider]?.label || selectedProvider} 配置已保存`, 'success');
      const updated = await window.api.byok.getProviders();
      setProviders(updated);
      setTimeout(() => setSavedStatus(''), 3000);
    } catch (err) {
      showToast(`保存失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  // 应用文风预设至当前选中的层级
  const handleApplyStylePreset = (preset: StylePresetMeta) => {
    if (styleTier === 'global') {
      setGlobalProfile({ ...preset.profile });
      showToast(`已套用【${preset.name}】至全局默认，点击底部保存生效`, 'success');
    } else if (styleTier === 'workspace') {
      setWorkspaceInherit(false);
      setWorkspaceProfile({
        pov: preset.profile.pov,
        tone: preset.profile.tone,
        cadence: preset.profile.cadence,
        deAiRigor: preset.profile.deAiRigor,
        customStylePrompt: preset.profile.customStylePrompt || '',
      });
      setWorkspaceBannedClichés([...preset.profile.bannedClichés]);
      showToast(`已套用【${preset.name}】至宇宙【${activeWorkspace?.name || ''}】，可微调并保存`, 'success');
    } else if (styleTier === 'project') {
      setProjectInherit(false);
      setProjectProfile({
        pov: preset.profile.pov,
        tone: preset.profile.tone,
        cadence: preset.profile.cadence,
        deAiRigor: preset.profile.deAiRigor,
        customStylePrompt: preset.profile.customStylePrompt || '',
      });
      setProjectBannedClichés([...preset.profile.bannedClichés]);
      showToast(`已套用【${preset.name}】至作品【${currentProject?.name || ''}】，可微调并保存`, 'success');
    }
  };

  // 保存当前所选层级的文风
  const handleSaveWritingStyle = async () => {
    setIsSavingStyle(true);
    try {
      if (styleTier === 'global') {
        // 1. 保存全局应用默认
        const cleaned: WritingStyleProfile = {
          ...globalProfile,
          tone: globalProfile.tone.trim(),
          bannedClichés: globalProfile.bannedClichés.map((c) => c.trim()).filter(Boolean),
          customStylePrompt: (globalProfile.customStylePrompt || '').trim(),
        };
        if (window?.api?.appSettings?.set) {
          await window.api.appSettings.set('global_writing_style', cleaned);
        }
        localStorage.setItem('archilore_global_writing_style', JSON.stringify(cleaned));
        setGlobalProfile(cleaned);
        showToast('全局应用默认文风档案已成功保存！', 'success');
      } else if (styleTier === 'workspace') {
        // 2. 保存宇宙世界观层
        if (!activeWorkspace) {
          showToast('未找到活动宇宙', 'error');
          return;
        }
        const currentSettings =
          typeof activeWorkspace.settings === 'string'
            ? JSON.parse(activeWorkspace.settings || '{}')
            : activeWorkspace.settings || {};
        const wsWritingStyle: WritingStyleProfile = {
          inherit: workspaceInherit,
          pov: workspaceProfile.pov || globalProfile.pov,
          tone: (workspaceProfile.tone || '').trim(),
          cadence: workspaceProfile.cadence || globalProfile.cadence,
          deAiRigor: workspaceProfile.deAiRigor || globalProfile.deAiRigor,
          bannedClichés: workspaceBannedClichés.map((c) => c.trim()).filter(Boolean),
          customStylePrompt: (workspaceProfile.customStylePrompt || '').trim(),
        };
        await updateWorkspace(activeWorkspace.id, {
          settings: { ...currentSettings, writingStyle: wsWritingStyle },
        });
        showToast(`宇宙【${activeWorkspace.name}】世界观文风档案已保存！`, 'success');
      } else if (styleTier === 'project') {
        // 3. 保存作品专属层
        if (!currentProject) {
          showToast('未选择活动作品，无法保存作品专属文风', 'error');
          return;
        }
        const currentSettings =
          typeof currentProject.settings === 'string'
            ? JSON.parse(currentProject.settings || '{}')
            : currentProject.settings || {};
        const projWritingStyle: WritingStyleProfile = {
          inherit: projectInherit,
          pov: projectProfile.pov || (workspaceInherit ? globalProfile.pov : workspaceProfile.pov || globalProfile.pov),
          tone: (projectProfile.tone || '').trim(),
          cadence: projectProfile.cadence || (workspaceInherit ? globalProfile.cadence : workspaceProfile.cadence || globalProfile.cadence),
          deAiRigor: projectProfile.deAiRigor || (workspaceInherit ? globalProfile.deAiRigor : workspaceProfile.deAiRigor || globalProfile.deAiRigor),
          bannedClichés: projectBannedClichés.map((c) => c.trim()).filter(Boolean),
          customStylePrompt: (projectProfile.customStylePrompt || '').trim(),
        };
        await updateProject(currentProject.id, {
          settings: { ...currentSettings, writingStyle: projWritingStyle },
        });
        showToast(`作品【${currentProject.name}】专属文风档案已保存！`, 'success');
      }
    } catch (err: any) {
      showToast(`保存失败: ${err?.message || err}`, 'error');
    } finally {
      setIsSavingStyle(false);
    }
  };

  // 添加禁忌词至当前层级
  const handleAddBannedCliché = () => {
    const trimmed = newBannedCliché.trim();
    if (!trimmed) return;

    if (styleTier === 'global') {
      if (!globalProfile.bannedClichés.includes(trimmed)) {
        setGlobalProfile((prev) => ({
          ...prev,
          bannedClichés: [...prev.bannedClichés, trimmed],
        }));
      }
    } else if (styleTier === 'workspace') {
      if (!workspaceBannedClichés.includes(trimmed)) {
        setWorkspaceBannedClichés((prev) => [...prev, trimmed]);
      }
    } else if (styleTier === 'project') {
      if (!projectBannedClichés.includes(trimmed)) {
        setProjectBannedClichés((prev) => [...prev, trimmed]);
      }
    }
    setNewBannedCliché('');
  };

  // 从当前层级移除禁忌词
  const handleRemoveBannedCliché = (word: string) => {
    if (styleTier === 'global') {
      setGlobalProfile((prev) => ({
        ...prev,
        bannedClichés: prev.bannedClichés.filter((c) => c !== word),
      }));
    } else if (styleTier === 'workspace') {
      setWorkspaceBannedClichés((prev) => prev.filter((c) => c !== word));
    } else if (styleTier === 'project') {
      setProjectBannedClichés((prev) => prev.filter((c) => c !== word));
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

  const THEMES: Array<{ id: PaperTheme; name: string; bgHex: string; textHex: string; borderHex: string }> = [
    { id: 'default', name: '纯净白', bgHex: '#ffffff', textHex: '#18181b', borderHex: '#e4e4e7' },
    { id: 'paper', name: '羊皮纸', bgHex: '#fbf8f1', textHex: '#2b2823', borderHex: '#e5ded0' },
    { id: 'eyecare', name: '豆沙绿', bgHex: '#eef5ee', textHex: '#203322', borderHex: '#d1ded1' },
    { id: 'night', name: '墨砚黑', bgHex: '#121316', textHex: '#e2e4e9', borderHex: '#2e3038' },
  ];

  return (
    <AnimatePresence>
      {isSettingsOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSettingsOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 select-none"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col h-[650px]"
          >
            {/* 顶栏与 Tab 切换器 */}
            <div className="px-6 py-3.5 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center shrink-0 bg-gray-50/50 dark:bg-gray-800/30">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xs">
                  {activeTab === 'models' && <Key className="w-4 h-4" />}
                  {activeTab === 'typography' && <Type className="w-4 h-4" />}
                  {activeTab === 'writing-style' && <Sparkles className="w-4 h-4" />}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    {activeTab === 'models' && <span>模型与 API 密钥设置</span>}
                    {activeTab === 'typography' && <span>文本排版与阅读偏好</span>}
                    {activeTab === 'writing-style' && <span>创作文风与伴写偏好</span>}
                  </h2>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {activeTab === 'models' && '自备 API Key 直连官方端点，密钥仅保存在系统钥匙串中'}
                    {activeTab === 'typography' && '定制字号、行距、中文字体与护眼纸张底色'}
                    {activeTab === 'writing-style' && '定制 AI 伴写的行文笔触、去 AI 味强度与禁忌套话黑名单'}
                  </p>
                </div>
              </div>

              {/* 中间 Tab 切换胶囊 */}
              <div className="flex items-center gap-1 bg-zinc-200/70 dark:bg-zinc-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('models')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'models'
                      ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>模型</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('typography')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'typography'
                      ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Type className="w-3.5 h-3.5" />
                  <span>排版</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('writing-style')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'writing-style'
                      ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>文风</span>
                </button>
              </div>

              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-xl transition hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ================================================================
                TAB 1: 模型与服务商配置
            ================================================================ */}
            {activeTab === 'models' && (
              <>
                <div className="flex-1 min-h-0 flex divide-x divide-gray-100 dark:divide-gray-800">
                  {/* 左侧服务商导航 */}
                  <div className="w-64 shrink-0 p-3.5 bg-gray-50/70 dark:bg-gray-900/50 overflow-y-auto space-y-4 text-xs">
                    <div>
                      <div className="px-2 pb-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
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
                                  ? 'bg-white dark:bg-gray-800 text-sky-600 dark:text-sky-400 font-bold shadow-xs border border-sky-200 dark:border-sky-800/80 ring-1 ring-sky-500/20'
                                  : 'text-gray-700 dark:text-gray-300 hover:bg-white/60 dark:hover:bg-gray-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Cpu className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-sky-500' : 'text-gray-400'}`} />
                                <span className="truncate">{meta.label}</span>
                              </div>
                              {has ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-medium shrink-0 flex items-center gap-0.5">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>就绪</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-gray-400 shrink-0">未配置</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="px-2 pb-1.5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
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
                                  ? 'bg-white dark:bg-gray-800 text-sky-600 dark:text-sky-400 font-bold shadow-xs border border-sky-200 dark:border-sky-800/80 ring-1 ring-sky-500/20'
                                  : 'text-gray-700 dark:text-gray-300 hover:bg-white/60 dark:hover:bg-gray-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Server className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-sky-500' : 'text-gray-400'}`} />
                                <span className="truncate">{meta.label}</span>
                              </div>
                              {has ? (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-medium shrink-0 flex items-center gap-0.5">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>就绪</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-gray-400 shrink-0">未配置</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 右侧核心参数表单 */}
                  <div className="flex-1 p-6 overflow-y-auto space-y-5 bg-white dark:bg-gray-900">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
                            {currentMeta.label}
                          </h3>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 font-medium border border-sky-200 dark:border-sky-800">
                            {currentMeta.badge}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                          {currentMeta.desc}
                        </p>
                      </div>
                    </div>

                    {/* API Key 输入框 */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                        <span>API 访问凭据 (Key)</span>
                        {providers.find((item) => item.provider === selectedProvider)?.hasKey && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> 系统钥匙串已保存
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <input
                          type={showKeyPassword ? 'text' : 'password'}
                          value={inputKey}
                          onChange={(e) => setInputKey(e.target.value)}
                          placeholder={
                            providers.find((item) => item.provider === selectedProvider)?.hasKey
                              ? '•••••••••••••••••••••••• (已配置，填写将覆盖)'
                              : 'sk-...'
                          }
                          className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none focus:ring-2 focus:ring-sky-500 text-xs font-mono pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKeyPassword(!showKeyPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                        >
                          {showKeyPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* 默认模型选择 */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                          默认使用模型 (Model ID)
                        </label>
                        <div className="flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setIsCustomModel(!isCustomModel)}
                            className="text-sky-600 dark:text-sky-400 hover:underline text-[11px] font-medium"
                          >
                            {isCustomModel ? '选择官方预设' : '手动输入模型名'}
                          </button>
                          <span className="text-gray-300 dark:text-gray-600">|</span>
                          <button
                            type="button"
                            onClick={handleSyncRemoteModels}
                            disabled={isSyncing}
                            className="text-gray-500 hover:text-sky-600 dark:hover:text-sky-400 text-[11px] flex items-center gap-1 font-medium disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin text-sky-500' : ''}`} />
                            <span>同步最新</span>
                          </button>
                        </div>
                      </div>

                      {isCustomModel ? (
                        <input
                          type="text"
                          value={customModelText}
                          onChange={(e) => setCustomModelText(e.target.value)}
                          placeholder="例如 deepseek-ai/DeepSeek-V3"
                          className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none focus:ring-2 focus:ring-sky-500 text-xs font-mono"
                        />
                      ) : (
                        <select
                          value={selectedModel}
                          onChange={(e) => setSelectedModel(e.target.value)}
                          className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none focus:ring-2 focus:ring-sky-500 text-xs font-medium cursor-pointer"
                        >
                          {models.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.id})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* 高级端点设置 */}
                    <div className="border-t border-gray-100 dark:border-gray-800 pt-3">
                      <button
                        type="button"
                        onClick={() => setIsAdvancedExpanded(!isAdvancedExpanded)}
                        className="flex items-center gap-1 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 cursor-pointer"
                      >
                        <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isAdvancedExpanded ? 'rotate-90' : ''}`} />
                        <span>高级网络端点 (Base URL)</span>
                      </button>

                      {isAdvancedExpanded && (
                        <div className="mt-2 space-y-1">
                          <input
                            type="text"
                            value={inputBaseUrl}
                            onChange={(e) => {
                              setInputBaseUrl(e.target.value);
                              setTestResult(null);
                            }}
                            placeholder={currentMeta.defaultUrlPlaceholder}
                            className="w-full px-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500 font-mono text-[11px]"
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
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/80 rounded-xl transition disabled:opacity-50 shadow-xs cursor-pointer"
                        >
                          {isTesting ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-500" />
                          ) : (
                            <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          )}
                          <span>{isTesting ? '正在探测连通性...' : '⚡ 测试连接'}</span>
                        </button>
                        <span className="text-[10.5px] text-gray-400">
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
                <div className="px-6 py-3 bg-gray-50/80 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
                  <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-emerald-500" />
                    <span>密钥受操作系统级安全硬件隔离，任何情况下绝不上载第三方</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    className="btn-studio-primary px-5 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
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
            {activeTab === 'typography' && (
              <>
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-white dark:bg-gray-900 text-xs">
                  {/* 字体选择 */}
                  <div>
                    <label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2 flex items-center gap-1.5">
                      <Type className="w-4 h-4 text-[#5671CB]" />
                      <span>文学字体栈 (全局生效)</span>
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
                                ? 'bg-[#5671CB]/10 border-[#5671CB] text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
                                : 'bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/80 dark:border-zinc-700/80 hover:border-zinc-300'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-sm">{f.label}</span>
                              {isActive && <Check className="w-3.5 h-3.5 text-[#5671CB]" />}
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
                                ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs'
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
                            ? 'bg-[#5671CB]/10 border-[#5671CB]/40 text-[#5671CB] dark:text-[#9cb1f7]'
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

                  {/* 护眼主题底色 */}
                  <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5">
                    <label className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-2 block">
                      护眼阅读底色
                    </label>
                    <div className="grid grid-cols-4 gap-3">
                      {THEMES.map((t) => {
                        const isSelected = paperTheme === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setPaperTheme(t.id)}
                            className={`h-14 rounded-2xl flex flex-col items-center justify-center p-2 border transition cursor-pointer relative ${
                              isSelected
                                ? 'ring-2 ring-[#5671CB] ring-offset-2 dark:ring-offset-gray-900 shadow-sm'
                                : 'hover:opacity-90'
                            }`}
                            style={{
                              backgroundColor: t.bgHex,
                              borderColor: isSelected ? '#5671CB' : t.borderHex,
                              color: t.textHex,
                            }}
                          >
                            <span className="font-bold text-xs">{t.name}</span>
                            {isSelected && (
                              <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#5671CB] text-white flex items-center justify-center text-[10px]">
                                ✓
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 排版效果即时预览卡片 */}
                  <div className="border-t border-zinc-100 dark:border-zinc-800 pt-5">
                    <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2 block">
                      排版即时渲染效果预览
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
                <div className="px-6 py-3 bg-gray-50/80 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>排版与阅读护眼偏好修改即时生效并持久化</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    className="btn-studio-primary px-5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    完成
                  </button>
                </div>
              </>
            )}

            {/* ================================================================
                TAB 3: 作品文风档案与叙事法则
            ================================================================ */}
            {/* ================================================================
                TAB 3: 三级文风架构与叙事法则 (全局应用整体 -> 宇宙空间 -> 作品专属)
            ================================================================ */}
            {activeTab === 'writing-style' && (() => {
              const isGlobal = styleTier === 'global';
              const isWorkspace = styleTier === 'workspace';
              const isProject = styleTier === 'project';

              const isInheriting = isWorkspace ? workspaceInherit : isProject ? projectInherit : false;

              const currentPov = isGlobal
                ? globalProfile.pov
                : isWorkspace
                ? workspaceInherit
                  ? globalProfile.pov
                  : workspaceProfile.pov || globalProfile.pov
                : projectInherit
                ? workspaceInherit
                  ? globalProfile.pov
                  : workspaceProfile.pov || globalProfile.pov
                : projectProfile.pov || globalProfile.pov;

              const currentTone = isGlobal
                ? globalProfile.tone
                : isWorkspace
                ? workspaceInherit
                  ? globalProfile.tone
                  : workspaceProfile.tone || ''
                : projectInherit
                ? workspaceInherit
                  ? globalProfile.tone
                  : workspaceProfile.tone || ''
                : projectProfile.tone || '';

              const currentCadence = isGlobal
                ? globalProfile.cadence
                : isWorkspace
                ? workspaceInherit
                  ? globalProfile.cadence
                  : workspaceProfile.cadence || globalProfile.cadence
                : projectInherit
                ? workspaceInherit
                  ? globalProfile.cadence
                  : workspaceProfile.cadence || globalProfile.cadence
                : projectProfile.cadence || globalProfile.cadence;

              const currentDeAiRigor = isGlobal
                ? globalProfile.deAiRigor
                : isWorkspace
                ? workspaceInherit
                  ? globalProfile.deAiRigor
                  : workspaceProfile.deAiRigor || globalProfile.deAiRigor
                : projectInherit
                ? workspaceInherit
                  ? globalProfile.deAiRigor
                  : workspaceProfile.deAiRigor || globalProfile.deAiRigor
                : projectProfile.deAiRigor || globalProfile.deAiRigor;

              const currentCustomPrompt = isGlobal
                ? globalProfile.customStylePrompt || ''
                : isWorkspace
                ? workspaceInherit
                  ? globalProfile.customStylePrompt || ''
                  : workspaceProfile.customStylePrompt || ''
                : projectInherit
                ? workspaceInherit
                  ? globalProfile.customStylePrompt || ''
                  : workspaceProfile.customStylePrompt || ''
                : projectProfile.customStylePrompt || '';

              const activeTierBanned = isGlobal
                ? globalProfile.bannedClichés
                : isWorkspace
                ? workspaceBannedClichés
                : projectBannedClichés;

              const inheritedBannedUpper = isWorkspace
                ? globalProfile.bannedClichés.map((c) => ({ word: c, source: '全局应用' }))
                : isProject
                ? [
                    ...globalProfile.bannedClichés.map((c) => ({ word: c, source: '全局应用' })),
                    ...workspaceBannedClichés.map((c) => ({
                      word: c,
                      source: `宇宙 · ${activeWorkspace?.name || '母体'}`,
                    })),
                  ]
                : [];

              const updateField = (
                field: 'pov' | 'tone' | 'cadence' | 'deAiRigor' | 'customStylePrompt',
                value: any
              ) => {
                if (isGlobal) {
                  setGlobalProfile((prev) => ({ ...prev, [field]: value }));
                } else if (isWorkspace) {
                  setWorkspaceInherit(false);
                  setWorkspaceProfile((prev) => ({ ...prev, [field]: value }));
                } else if (isProject) {
                  setProjectInherit(false);
                  setProjectProfile((prev) => ({ ...prev, [field]: value }));
                }
              };

              return (
                <>
                  <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white dark:bg-gray-900 text-xs">
                    {/* 1. 生效范围选择与继承控制 */}
                    <div className="flex items-center justify-between pb-3.5 border-b border-gray-100 dark:border-gray-800">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">配置生效范围:</span>
                        <div className="inline-flex p-0.5 bg-gray-100 dark:bg-gray-800 rounded-xl">
                          {currentProject && (
                            <button
                              type="button"
                              onClick={() => setStyleTier('project')}
                              className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                                isProject
                                  ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span className="max-w-[120px] truncate">作品: {currentProject.name}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setStyleTier('workspace')}
                            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                              isWorkspace
                                ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                            }`}
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span className="max-w-[120px] truncate">宇宙: {activeWorkspace?.name || '默认宇宙'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStyleTier('global')}
                            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                              isGlobal
                                ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>全局默认</span>
                          </button>
                        </div>
                      </div>

                      {/* 继承上级开关 */}
                      {!isGlobal && (
                        <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isInheriting}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              if (isWorkspace) {
                                setWorkspaceInherit(checked);
                                if (!checked) {
                                  setWorkspaceProfile({
                                    pov: globalProfile.pov,
                                    tone: globalProfile.tone,
                                    cadence: globalProfile.cadence,
                                    deAiRigor: globalProfile.deAiRigor,
                                    customStylePrompt: globalProfile.customStylePrompt,
                                  });
                                }
                              } else if (isProject) {
                                setProjectInherit(checked);
                                if (!checked) {
                                  const base = workspaceInherit ? globalProfile : workspaceProfile;
                                  setProjectProfile({
                                    pov: base.pov || globalProfile.pov,
                                    tone: base.tone || globalProfile.tone,
                                    cadence: base.cadence || globalProfile.cadence,
                                    deAiRigor: base.deAiRigor || globalProfile.deAiRigor,
                                    customStylePrompt: base.customStylePrompt || '',
                                  });
                                }
                              }
                            }}
                            className="w-3.5 h-3.5 text-[#5671CB] rounded border-gray-300 dark:border-gray-600 focus:ring-[#5671CB]"
                          />
                          <span>{isWorkspace ? '继承全局设置' : '继承宇宙世界观'}</span>
                        </label>
                      )}
                    </div>

                    {/* 2. 经典预设快速套用 */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-[#5671CB]" />
                          <span>快速套用经典文风</span>
                        </span>
                        <span className="text-[10.5px] text-gray-400">点击自动填充基调与白描去AI参数</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {STYLE_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleApplyStylePreset(p)}
                            className="p-2.5 rounded-xl border border-gray-200/80 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/40 hover:border-[#5671CB]/50 hover:bg-[#5671CB]/5 transition cursor-pointer text-left group"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-xs text-gray-900 dark:text-gray-100 group-hover:text-[#5671CB]">
                                {p.name}
                              </span>
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-200/60 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                                {p.badge}
                              </span>
                            </div>
                            <p className="text-[10px] text-gray-400 truncate mt-1">
                              {p.description}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 3. 核心参数：行文基调与去 AI 味白描 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* 核心基调 */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                          <span>核心行文基调与氛围</span>
                          <span className="text-[10px] text-gray-400 font-normal">注入伴写提示词</span>
                        </label>
                        <input
                          type="text"
                          value={currentTone}
                          onChange={(e) => updateField('tone', e.target.value)}
                          placeholder="如：冷峻硬核、热血爽快、古典文雅、悬疑反转"
                          className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-2 focus:ring-[#5671CB] text-xs"
                        />
                      </div>

                      {/* 去 AI 味白描强度 */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                          <span>去 AI 味白描强度</span>
                          <span className="text-[10px] text-gray-400 font-normal">抑制套话与空洞词</span>
                        </label>
                        <div className="grid grid-cols-3 gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                          {[
                            { id: 'off' as const, label: '常规' },
                            { id: 'standard' as const, label: '标准 (推荐)' },
                            { id: 'strict' as const, label: '极严苛' },
                          ].map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => updateField('deAiRigor', item.id)}
                              className={`py-1.5 px-1 rounded-lg text-xs font-medium transition cursor-pointer text-center truncate ${
                                currentDeAiRigor === item.id
                                  ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 4. 禁忌套话与烂梗黑名单 */}
                    <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                            禁忌套话过滤黑名单
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900">
                            本层 {activeTierBanned.length} 条
                          </span>
                        </div>
                        {inheritedBannedUpper.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowInheritedBanned(!showInheritedBanned)}
                            className="text-[11px] text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 flex items-center gap-0.5 cursor-pointer"
                          >
                            <span>已自动合并上级 {inheritedBannedUpper.length} 条过滤词</span>
                            <ChevronDown className={`w-3 h-3 transition-transform ${showInheritedBanned ? 'rotate-180' : ''}`} />
                          </button>
                        )}
                      </div>

                      {/* 展开的上级继承词汇 */}
                      {showInheritedBanned && inheritedBannedUpper.length > 0 && (
                        <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200/60 dark:border-gray-700/60 flex flex-wrap gap-1">
                          {inheritedBannedUpper.map((item, idx) => (
                            <span
                              key={`${item.word}-${idx}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-zinc-800 text-gray-500 text-[10px] border border-gray-200 dark:border-gray-700"
                              title={`继承自：${item.source}`}
                            >
                              <Lock className="w-2.5 h-2.5 text-gray-400" />
                              <span>{item.word}</span>
                              <span className="text-[8px] text-gray-400">({item.source})</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* 当前层级词汇标签栏 */}
                      <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 min-h-[44px]">
                        {activeTierBanned.length === 0 ? (
                          <span className="text-[11px] text-gray-400 px-1">
                            暂未添加本层特有禁忌词，可在下方输入框添加
                          </span>
                        ) : (
                          activeTierBanned.map((cliche) => (
                            <span
                              key={cliche}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-800 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/60 text-xs shadow-2xs group"
                            >
                              <span>{cliche}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveBannedCliché(cliche)}
                                className="text-gray-400 hover:text-rose-600 dark:hover:text-rose-300 ml-0.5 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          ))
                        )}
                      </div>

                      {/* 添加输入框 */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newBannedCliché}
                          onChange={(e) => setNewBannedCliché(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddBannedCliché();
                            }
                          }}
                          placeholder="输入要禁用的词汇或套话（如：嘴角勾起一抹弧度、深吸一口气），按回车添加..."
                          className="flex-1 px-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-[#5671CB] text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleAddBannedCliché}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-medium cursor-pointer"
                        >
                          添加
                        </button>
                      </div>
                    </div>

                    {/* 5. 渐进式折叠：高级微调 */}
                    <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
                      <button
                        type="button"
                        onClick={() => setIsAdvancedStyleOpen(!isAdvancedStyleOpen)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 cursor-pointer"
                      >
                        <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isAdvancedStyleOpen ? 'rotate-90' : ''}`} />
                        <span>高级微调 (POV 叙事视角、句式节奏、Prompt 附注)</span>
                      </button>

                      {isAdvancedStyleOpen && (
                        <div className="mt-3 space-y-3 pt-1">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* POV 视角 */}
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                叙事视角 (POV 锁定)
                              </label>
                              <div className="grid grid-cols-3 gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                                {[
                                  { id: 'third_limited' as const, label: '第三人称限知' },
                                  { id: 'third_omniscient' as const, label: '第三人称全知' },
                                  { id: 'first_person' as const, label: '第一人称' },
                                ].map((item) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => updateField('pov', item.id)}
                                    className={`py-1.5 px-1 rounded-lg text-xs font-medium transition cursor-pointer text-center truncate ${
                                      currentPov === item.id
                                        ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* 句式律动 */}
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                句式律动节奏
                              </label>
                              <div className="grid grid-cols-3 gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
                                {[
                                  { id: 'short_impact' as const, label: '短句冲击' },
                                  { id: 'balanced' as const, label: '自然平衡' },
                                  { id: 'literary_long' as const, label: '文学长句' },
                                ].map((item) => (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => updateField('cadence', item.id)}
                                    className={`py-1.5 px-1 rounded-lg text-xs font-medium transition cursor-pointer text-center truncate ${
                                      currentCadence === item.id
                                        ? 'bg-white dark:bg-zinc-700 text-[#5671CB] dark:text-[#9cb1f7] shadow-xs font-semibold'
                                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                                    }`}
                                  >
                                    {item.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>

                          {/* 专属风格提示词 */}
                          <div className="space-y-1.5">
                            <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                              <span>专属补充风格提示词 (Prompt 附注)</span>
                              <span className="text-[10px] text-gray-400 font-normal">可选个性化设定</span>
                            </label>
                            <input
                              type="text"
                              value={currentCustomPrompt}
                              onChange={(e) => updateField('customStylePrompt', e.target.value)}
                              placeholder="例如：注重动作前后因果关系，章末多设悬念留钩"
                              className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-[#5671CB] text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 6. 常驻底栏 (Fixed Sticky Footer) */}
                  <div className="px-6 py-3 bg-gray-50/80 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
                    <div className="text-[11px] text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                      <span className="inline-block w-2 h-2 rounded-full bg-blue-500" />
                      <span>
                        当前配置目标：
                        <strong className="text-gray-700 dark:text-gray-200 ml-1">
                          {isProject
                            ? `📖 作品【${currentProject?.name || '当前作品'}】专属`
                            : isWorkspace
                            ? `🌌 宇宙【${activeWorkspace?.name || '当前宇宙'}】通用`
                            : '🌐 全局应用默认'}
                        </strong>
                        {isInheriting && <span className="text-blue-500 ml-1">(继承上级)</span>}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveWritingStyle}
                      disabled={isSavingStyle}
                      className="btn-studio-primary px-6 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition"
                    >
                      {isSavingStyle ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>保存文风设置</span>
                    </button>
                  </div>
                </>
              );
            })()}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

// ============================================================================
// ArchiLore — 筑界欢迎与创世中心 (Welcome Hub)
// 沉浸从容的非阻塞工作台着陆页：支持内嵌构思、一键空白新建、历史项目即时继续
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  Sparkles,
  FileText,
  BookOpen,
  Clapperboard,
  ArrowRight,
  Clock,
  Key,
  Cpu,
  BrainCircuit,
  Loader2,
  Plus,
  Compass,
  Check,
  AlertCircle,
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

const INSPIRATION_PRESETS = [
  {
    title: '赛博仿生医师',
    tag: '科幻 · 悬疑',
    prompt:
      '赛博朋克九龙城寨，一名能听见电路低语的仿生人针灸医师，在黑市诊所卷入义体暴动事件，追查制造失忆仿生人的幕后企业巨头...',
  },
  {
    title: '蒸汽雾夜神探',
    tag: '奇幻 · 侦探',
    prompt:
      '维多利亚时代蒸汽朋克伦底纽姆，机械侦探调查雾夜钟楼连环失踪案，发现齿轮魔导实验与异维邪神的降临阴谋...',
  },
  {
    title: '星际失落星环',
    tag: '硬科幻 · 远征',
    prompt:
      '恒星级流浪方舟舰队在引力透镜漩涡中发现失落的戴森球残骸，三名不同流亡氏族的科学家必须破译远古熄灭星图...',
  },
  {
    title: '东方画道游仙',
    tag: '古典 · 志怪',
    prompt:
      '东方志怪仙侠，以天地为宣纸、以神魂点丹青的游方散仙，借一副百鬼夜行图游历三千大千世界，调解精怪与人族执念...',
  },
];

export const WelcomeHub: React.FC = () => {
  const {
    projects,
    openProject,
    createBlankProject,
    createProjectWithWizard,
    setIsSettingsOpen,
    isSettingsOpen,
  } = useProjectStore();
  const { loadOutline } = useOutlineStore();
  const { getActiveWorkspace, setIsWorkspaceModalOpen } = useWorkspaceStore();
  const activeWorkspace = getActiveWorkspace();

  const [prompt, setPrompt] = useState('');
  const [provider, setProvider] = useState('zai-coding-cn');
  const [modelId, setModelId] = useState('glm-5.3-flash');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider('zai-coding-cn'));
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [providers, setProviders] = useState<
    Array<{ provider: string; hasKey: boolean; enabled: boolean; defaultModel?: string }>
  >([]);

  // 刷新凭据状态与模型列表
  const refreshProviders = async () => {
    try {
      const list = await window.api.byok.getProviders();
      setProviders(list);
      const current = list.find((p) => p.provider === provider);
      if (current?.defaultModel) {
        setModelId(current.defaultModel);
      } else {
        setModelId(getDefaultModelForProvider(provider));
      }

      // 如果当前服务商无 Key，自动寻找有 Key 的服务商推荐
      if (!current?.hasKey) {
        const available = list.find((p) => p.hasKey);
        if (available) {
          setProvider(available.provider);
          setModelId(available.defaultModel || getDefaultModelForProvider(available.provider));
        }
      }

      // 加载该服务商的模型列表
      try {
        const mList = await window.api.byok.getModels(provider);
        if (mList && mList.length > 0) {
          setModels(mList);
        }
      } catch {
        setModels(getModelsForProvider(provider));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshProviders();
  }, [isSettingsOpen]);

  const currentProviderInfo = providers.find((p) => p.provider === provider);
  const hasKey = currentProviderInfo?.hasKey ?? false;
  const activeMeta = models.find((m) => m.id === modelId) || findModelMeta(provider, modelId);

  const handleProviderChange = async (newProvider: string) => {
    setProvider(newProvider);
    const pInfo = providers.find((p) => p.provider === newProvider);
    const def = pInfo?.defaultModel || getDefaultModelForProvider(newProvider);
    setModelId(def);
    try {
      const list = await window.api.byok.getModels(newProvider);
      if (list && list.length > 0) {
        setModels(list);
        return;
      }
    } catch {
      // ignore
    }
    setModels(getModelsForProvider(newProvider));
  };

  // 一句话创世生成
  const handleWizardSubmit = async () => {
    if (!prompt.trim()) {
      showToast('请输入你的故事脑洞梗概', 'info');
      return;
    }
    if (!hasKey) {
      showToast(`请先配置 ${provider.toUpperCase()} 的 API 密钥`, 'warning');
      setIsSettingsOpen(true);
      return;
    }

    setIsGenerating(true);
    setLoadingStep('Pi Agent 正在推演故事宏观背景与世界观公理...');
    const stepTimer = setTimeout(() => {
      setLoadingStep('正在构建首发角色卡片与全书多幕大纲...');
    }, 4000);

    try {
      const res = await createProjectWithWizard(prompt.trim(), provider, modelId);
      await loadOutline(res.projectId);
      showToast(`故事《${res.projectName}》创世完成，已载入工作台！`, 'success');
    } catch (err) {
      showToast(
        `创世生成失败: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      clearTimeout(stepTimer);
      setIsGenerating(false);
      setLoadingStep('');
    }
  };

  // 快捷创建空白项目
  const handleCreateBlank = async (name = '未命名长篇', template = 'novel') => {
    try {
      const p = await createBlankProject(name, template);
      showToast(`已创建空白作品《${p.name}》，开启纯净写作`, 'success');
    } catch (err) {
      showToast(`创建失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  // 打开历史项目
  const handleOpenProject = async (id: string) => {
    try {
      await openProject(id);
      await loadOutline(id);
      showToast('作品已加载', 'success');
    } catch (err) {
      showToast(`打开失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  return (
    <div className="flex-1 h-full overflow-y-auto bg-gradient-to-b from-gray-50/70 via-gray-50/30 to-white dark:from-gray-950 dark:via-gray-900/60 dark:to-gray-900 p-8 flex flex-col justify-between selection:bg-sky-500/20">
      <div className="max-w-4xl w-full mx-auto space-y-8 my-auto py-6">
        {/* 顶部 Hero 欢迎与品牌介绍 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="text-center space-y-3"
        >
          <div className="inline-flex items-center justify-center p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700/80 rounded-2xl shadow-md shadow-sky-500/5 mb-1">
            <Building2 className="w-8 h-8 text-sky-600 dark:text-sky-400" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-gray-100 flex items-center justify-center gap-2">
            <span>筑界 (ArchiLore)</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400 font-medium">
              v0.1.0
            </span>
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xl mx-auto leading-relaxed">
            个人创作者的「全模态 IP 创世工坊」。以 Pi Agent 为微内核，集世界观构筑、长文伴写推演与出版级排版于一体。
          </p>
          <div className="pt-1">
            <button
              onClick={() => setIsWorkspaceModalOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1 bg-white/90 dark:bg-gray-800/90 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-gray-200 dark:border-gray-700/80 hover:border-sky-400 rounded-full shadow-xs text-xs transition cursor-pointer"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeWorkspace?.color || '#0ea5e9' }}
              />
              <span className="text-gray-500 dark:text-gray-400">当前归属宇宙：</span>
              <span className="font-bold text-gray-800 dark:text-gray-100">{activeWorkspace?.name || '主创世宇宙'}</span>
              <span className="text-sky-600 dark:text-sky-400 font-medium text-[11px] ml-0.5">
                切换 / 开辟 ➔
              </span>
            </button>
          </div>
        </motion.div>

        {/* 核心功能区：原生一句话创世输入卡片 */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="bg-white dark:bg-gray-900/90 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-xl shadow-gray-200/40 dark:shadow-none p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-500 animate-pulse" />
              <h2 className="text-sm font-bold text-gray-800 dark:text-gray-200">
                一句话创世灵感框
              </h2>
            </div>
            <span className="text-[11px] text-gray-400 hidden sm:inline">
              输入脑洞梗概，Pi Agent 30秒解构世界观公理、主要人物与主线大纲
            </span>
          </div>

          {/* 梗概输入框 */}
          <div className="relative">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isGenerating) {
                  e.preventDefault();
                  handleWizardSubmit();
                }
              }}
              disabled={isGenerating}
              placeholder="在此写下一句话故事构思，例如：赛博朋克九龙城寨，一名能听见电路低语的仿生人针灸医师..."
              className="w-full px-4 py-3 text-sm bg-gray-50/70 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700/80 rounded-xl focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 focus:outline-none transition resize-none text-gray-800 dark:text-gray-100 placeholder-gray-400"
            />
          </div>

          {/* 快速灵感标签 */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-gray-400 flex items-center gap-1">
              <Compass className="w-3 h-3 text-gray-400" />
              <span>灵感起点:</span>
            </span>
            {INSPIRATION_PRESETS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(chip.prompt)}
                disabled={isGenerating}
                className="px-2.5 py-1 text-xs bg-gray-100 hover:bg-sky-50 hover:text-sky-600 dark:bg-gray-800 dark:hover:bg-gray-700/70 text-gray-600 dark:text-gray-300 rounded-lg transition border border-transparent hover:border-sky-200 dark:hover:border-sky-800/60 flex items-center gap-1"
              >
                <span>{chip.title}</span>
                <span className="text-[10px] text-gray-400 font-normal">({chip.tag})</span>
              </button>
            ))}
          </div>

          {/* 底部模型选择栏与生成按钮 */}
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value)}
                disabled={isGenerating}
                className="px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none font-medium text-gray-700 dark:text-gray-300"
              >
                <option value="zai-coding-cn">智谱 GLM Coding Plan (专享端点)</option>
                <option value="deepseek">DeepSeek (官方端点)</option>
                <option value="openai">OpenAI (官方端点)</option>
                <option value="google">Google Gemini (官方端点)</option>
                <option value="anthropic">Anthropic Claude (官方端点)</option>
                <option value="openrouter">OpenRouter (多模型网关)</option>
                <option value="zai">Z.AI Coding (国际端点)</option>
              </select>

              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                disabled={isGenerating}
                className="px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none font-medium text-gray-700 dark:text-gray-300 max-w-[200px] truncate"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.tag ? `[${m.tag}]` : ''}
                  </option>
                ))}
              </select>

              {/* 密钥状态提示与快捷配置按钮 */}
              {hasKey ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium px-2 py-1 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg">
                  <Check className="w-3 h-3" />
                  <span>已就绪</span>
                </span>
              ) : (
                <button
                  onClick={() => setIsSettingsOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline px-2 py-1 bg-amber-50 dark:bg-amber-950/40 rounded-lg transition"
                >
                  <Key className="w-3 h-3 text-amber-500" />
                  <span>未配置 Key · 点击前往</span>
                </button>
              )}
            </div>

            <button
              onClick={handleWizardSubmit}
              disabled={isGenerating || !prompt.trim()}
              className="px-5 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl shadow-md shadow-sky-500/20 transition flex items-center justify-center gap-2 shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>推演中...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>开始创世 (⌘+Enter)</span>
                </>
              )}
            </button>
          </div>

          {/* 生成进行状态提示 */}
          {isGenerating && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="p-3 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 rounded-xl text-xs text-sky-800 dark:text-sky-300 flex items-center gap-2 animate-pulse"
            >
              <Loader2 className="w-4 h-4 animate-spin text-sky-500 shrink-0" />
              <span>{loadingStep || 'Pi Agent 正在编织故事结构...'}</span>
            </motion.div>
          )}
        </motion.div>

        {/* 快捷创作模式卡片阵列 */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div
            onClick={() => handleCreateBlank('未命名长篇', 'novel')}
            className="group p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-sky-400 dark:hover:border-sky-600 rounded-2xl cursor-pointer transition shadow-xs hover:shadow-md space-y-2"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-gray-800 dark:text-gray-200 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition">
              空白长篇小说
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              跳过 AI 生成，直接建立空白卷与第一章，进入沉浸纯净自由写作。
            </p>
          </div>

          <div
            onClick={() => handleCreateBlank('未命名剧本', 'screenplay')}
            className="group p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-purple-400 dark:hover:border-purple-600 rounded-2xl cursor-pointer transition shadow-xs hover:shadow-md space-y-2"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Clapperboard className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-gray-800 dark:text-gray-200 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition">
              影视剧本工程
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              标准戏剧与分场格式，专为剧作者优化的场面提示与对白排版。
            </p>
          </div>

          <div
            onClick={() => setIsSettingsOpen(true)}
            className="group p-4 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-emerald-400 dark:hover:border-emerald-600 rounded-2xl cursor-pointer transition shadow-xs hover:shadow-md space-y-2"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Key className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-gray-800 dark:text-gray-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
              BYOK 密钥配置
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              安全硬件钥匙串加密存储，支持智谱 Coding Plan、DeepSeek、OpenAI。
            </p>
          </div>
        </motion.div>

        {/* 历史作品列表 (若存在已建项目) */}
        {projects.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.15 }}
            className="space-y-2.5"
          >
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>最近作品库 ({projects.length})</span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {projects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => handleOpenProject(p.id)}
                  className="p-3 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 hover:border-sky-300 dark:hover:border-sky-700 rounded-xl cursor-pointer transition flex items-center justify-between group"
                >
                  <div className="truncate mr-2">
                    <div className="font-bold text-xs text-gray-800 dark:text-gray-200 truncate group-hover:text-sky-600 dark:group-hover:text-sky-400 transition">
                      {p.name}
                    </div>
                    <div className="text-[10px] text-gray-400 truncate mt-0.5">
                      {p.description || '暂无梗概'}
                    </div>
                  </div>
                  <button className="text-[11px] font-medium text-sky-600 dark:text-sky-400 shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>打开</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* 底部快捷键提示 */}
      <div className="text-center text-[11px] text-gray-400 space-x-4 py-2 border-t border-gray-200/50 dark:border-gray-800/50">
        <span>⌘K 全局指令面板</span>
        <span>·</span>
        <span>⌘\ 极简专注模式</span>
        <span>·</span>
        <span>⌘+Shift+L 大纲侧边栏</span>
        <span>·</span>
        <span>⌘+Shift+R 伴写助手</span>
      </div>
    </div>
  );
};

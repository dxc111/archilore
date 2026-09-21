// ============================================================================
// Archilore — 筑界欢迎与创世中心 (Welcome Hub)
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
  Trash2,
  Upload,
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
import { ArchiloreLogo } from '../common/ArchiloreLogo';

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
      showToast(`故事《${res.projectName}》创建完成，已载入工作台！`, 'success');
    } catch (err) {
      showToast(
        `故事生成失败: ${err instanceof Error ? err.message : String(err)}`,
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
    <div className="flex-1 h-full overflow-y-auto bg-[#FAFAFA] dark:bg-[#121214] px-4 py-3 sm:px-8 sm:py-4 flex flex-col justify-between selection:bg-[#5671CB]/20 selection:text-current">
      <div className="max-w-4xl w-full mx-auto my-auto py-1 space-y-3 sm:space-y-3.5">
        {/* 顶部 Hero 欢迎与品牌介绍 */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="text-center space-y-1.5"
        >
          <div className="inline-flex items-center justify-center p-2 bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 rounded-xl shadow-2xs mb-0.5">
            <ArchiloreLogo size={24} variant="brand" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 flex items-center justify-center gap-2">
            <span>筑界 (Archilore)</span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-lg mx-auto leading-normal">
            专为小说与故事创作者打造的沉浸式工作台。理清人物与情节大纲，让灵感随笔流淌。
          </p>
          <div className="pt-0.5">
            <button
              onClick={() => setIsWorkspaceModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-white dark:bg-[#18181B] hover:bg-zinc-50 dark:hover:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-full shadow-2xs text-[11px] transition cursor-pointer text-zinc-600 dark:text-zinc-300"
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: activeWorkspace?.color || '#5671CB' }}
              />
              <span className="text-zinc-400 dark:text-zinc-500">当前宇宙空间：</span>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">{activeWorkspace?.name || '默认宇宙'}</span>
              <span className="text-zinc-400 dark:text-zinc-500 text-[10px] ml-0.5">
                切换 ▾
              </span>
            </button>
          </div>
        </motion.div>

        {/* 核心功能区：故事灵感起草卡片 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          className="bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 rounded-xl shadow-xs p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#5671CB]" />
              <h2 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                从灵感开启新故事
              </h2>
            </div>
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 hidden sm:inline">
              输入脑洞梗概，自动为你梳理故事背景、人物卡片与多幕大纲
            </span>
          </div>

          {/* 梗概输入框 */}
          <div className="relative">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !isGenerating) {
                  e.preventDefault();
                  handleWizardSubmit();
                }
              }}
              disabled={isGenerating}
              placeholder="在此写下一句话故事构思，例如：赛博朋克九龙城寨，一名能听见电路低语的针灸医师在黑市卷入纠纷..."
              className="w-full px-3 py-2 text-xs sm:text-sm bg-zinc-50/60 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-lg focus:ring-1 focus:ring-[#5671CB] focus:border-[#5671CB] focus:bg-white dark:focus:bg-[#18181B] focus:outline-none transition resize-none text-zinc-800 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 leading-relaxed"
            />
          </div>

          {/* 快速灵感标签 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 flex items-center gap-1 mr-0.5 shrink-0">
              <Compass className="w-3 h-3 text-zinc-400" />
              <span>灵感参考:</span>
            </span>
            {INSPIRATION_PRESETS.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(chip.prompt)}
                disabled={isGenerating}
                className="px-2 py-0.5 text-[11px] bg-zinc-100/70 hover:bg-zinc-200/80 dark:bg-zinc-800/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-md transition border border-transparent flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span className="font-medium">{chip.title}</span>
                <span className="text-[10px] text-zinc-400 dark:text-zinc-500">· {chip.tag}</span>
              </button>
            ))}
          </div>

          {/* 底部模型选择栏与生成按钮 */}
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value)}
                disabled={isGenerating}
                className="px-2 py-1 bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-md outline-none text-zinc-700 dark:text-zinc-300 text-xs focus:border-[#5671CB]"
              >
                <option value="zai-coding-cn">智谱 GLM Coding Plan</option>
                <option value="deepseek">DeepSeek</option>
                <option value="openai">OpenAI</option>
                <option value="google">Google Gemini</option>
                <option value="anthropic">Anthropic Claude</option>
                <option value="openrouter">OpenRouter</option>
                <option value="zai">Z.AI Coding</option>
              </select>

              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                disabled={isGenerating}
                className="px-2 py-1 bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/80 rounded-md outline-none text-zinc-700 dark:text-zinc-300 text-xs max-w-[170px] truncate focus:border-[#5671CB]"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {m.tag ? `[${m.tag}]` : ''}
                  </option>
                ))}
              </select>

              {/* 密钥状态提示与快捷配置按钮 */}
              {hasKey ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 rounded">
                  <Check className="w-3 h-3" />
                  <span>已配置</span>
                </span>
              ) : (
                <button
                  onClick={() => setIsSettingsOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline px-1.5 py-0.5 bg-amber-50 dark:bg-amber-950/30 rounded transition"
                >
                  <Key className="w-3 h-3 text-amber-500" />
                  <span>设置 API Key</span>
                </button>
              )}
            </div>

            <button
              onClick={handleWizardSubmit}
              disabled={isGenerating || !prompt.trim()}
              className="btn-primary px-4 py-1.5 disabled:opacity-50 font-medium text-xs rounded-lg shadow-2xs transition flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>构思中...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>开始构思故事</span>
                </>
              )}
            </button>
          </div>

          {/* 生成进行状态提示 */}
          {isGenerating && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="p-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs text-zinc-700 dark:text-zinc-300 flex items-center gap-2"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5671CB] shrink-0" />
              <span>{loadingStep || '写作助手正在为你构思故事骨架...'}</span>
            </motion.div>
          )}
        </motion.div>

        {/* 历史作品列表 (若存在已建项目，清晰呈现，避免深埋在下方) */}
        {projects.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.08 }}
            className="space-y-1.5"
          >
            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 px-0.5">
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-zinc-400" />
                <span>继续最近写作 ({projects.length})</span>
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => useProjectStore.getState().setIsImportModalOpen(true)}
                  className="text-zinc-500 hover:text-[#5671CB] dark:hover:text-[#8fa2eb] transition flex items-center gap-1 cursor-pointer text-xs"
                >
                  <Upload className="w-3 h-3" />
                  <span>导入 TXT</span>
                </button>
                <button
                  onClick={() => useProjectStore.getState().setIsRecycleBinModalOpen(true)}
                  className="text-zinc-400 hover:text-rose-600 transition flex items-center gap-1 cursor-pointer text-xs"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>回收站</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-0.5">
              {projects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => handleOpenProject(p.id)}
                  className="p-2.5 px-3 bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition flex items-center justify-between group shadow-2xs hover:shadow-xs"
                >
                  <div className="truncate mr-2 flex-1">
                    <div className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 truncate group-hover:text-[#5671CB] transition">
                      {p.name}
                    </div>
                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                      {p.description || '暂无梗概描述'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await useProjectStore.getState().trashProject(p.id);
                          showToast(`作品【${p.name}】已移入回收站`, 'success');
                        } catch {
                          showToast('移入回收站失败', 'error');
                        }
                      }}
                      className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-rose-600 transition cursor-pointer"
                      title="移入回收站"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-medium text-[#5671CB] shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <span>进入</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* 快捷创作模式卡片阵列 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.1 }}
          className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
        >
          <div
            onClick={() => useProjectStore.getState().setIsNewProjectModalOpen(true)}
            className="group p-2.5 sm:p-3 bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition shadow-2xs hover:shadow-xs flex items-center gap-2.5 text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[#5671CB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Plus className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 group-hover:text-[#5671CB] transition truncate">
                新建作品工坊
              </h3>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                长篇小说与剧本
              </p>
            </div>
          </div>

          <div
            onClick={() => useProjectStore.getState().setIsImportModalOpen(true)}
            className="group p-2.5 sm:p-3 bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition shadow-2xs hover:shadow-xs flex items-center gap-2.5 text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[#5671CB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Upload className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 group-hover:text-[#5671CB] transition truncate">
                导入已有作品
              </h3>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                本地 TXT / Markdown
              </p>
            </div>
          </div>

          <div
            onClick={() => useProjectStore.getState().setIsWizardOpen(true)}
            className="group p-2.5 sm:p-3 bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition shadow-2xs hover:shadow-xs flex items-center gap-2.5 text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[#5671CB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 group-hover:text-[#5671CB] transition truncate">
                灵感故事向导
              </h3>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                自动构建设定大纲
              </p>
            </div>
          </div>

          <div
            onClick={() => setIsSettingsOpen(true)}
            className="group p-2.5 sm:p-3 bg-white dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl cursor-pointer transition shadow-2xs hover:shadow-xs flex items-center gap-2.5 text-left"
          >
            <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[#5671CB] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
              <Key className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 group-hover:text-[#5671CB] transition truncate">
                设置与 API 密钥
              </h3>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                管理模型 Key 与端点
              </p>
            </div>
          </div>
        </motion.div>
      </div>

      {/* 底部快捷键提示 */}
      <div className="text-center text-[11px] text-zinc-400 dark:text-zinc-500 space-x-3 py-1 shrink-0">
        <span>⌘K 快捷指令</span>
        <span>·</span>
        <span>⌘\ 沉浸专注</span>
        <span>·</span>
        <span>⌘+Shift+L 目录大纲</span>
        <span>·</span>
        <span>⌘+Shift+R 写作助手</span>
      </div>
    </div>
  );
};

// ============================================================================
// Archilore — Pi Agent 伴写助手 & 世界观资产面板 (Motion + Lucide 矢量重塑版)
// 包含物理弹簧 Tab 滑动指示器、矢量精密图标、微交互手感与深度自适应
// ============================================================================

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot,
  ScrollText,
  Users,
  ShieldAlert,
  ShieldCheck,
  ChevronRight,
  ArrowDownToLine,
  Copy,
  Check,
  RotateCw,
  Send,
  Plus,
  Search,
  User,
  Trash2,
  Sparkles,
  AlertTriangle,
  Swords,
  CloudRain,
  MessageSquareQuote,
  Theater,
  Puzzle,
  ChevronDown,
  Cpu,
  BrainCircuit,
  Sliders,
  RefreshCw,
} from 'lucide-react';
import { useAgentStore } from '../../stores/agent.store';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useUIStore } from '../../stores/ui.store';
import { showToast } from '../../stores/toast.store';
import { Tooltip } from '../common/Tooltip';
import {
  getModelsForProvider,
  getDefaultModelForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';
import { STYLE_PRESETS } from '@shared/style-presets';
import { WritingStylePanel } from './WritingStylePanel';

const CATEGORY_MAP: Record<string, { label: string; color: string }> = {
  power: { label: '力量体系', color: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400' },
  physics: { label: '物理法则', color: 'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400' },
  geography: { label: '地理空间', color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400' },
  society: { label: '社会阶层', color: 'bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-400' },
  constraint: { label: '行为红线', color: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400' },
  custom: { label: '世界设定', color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
};

const INSPIRATION_CHIPS = [
  { label: '激化冲突', icon: Swords, prompt: '加快当前叙事节奏，引入突发危机或理念交锋' },
  { label: '环境渲染', icon: CloudRain, prompt: '丰富当前场景的光影细节、气味声效与压抑/神秘氛围' },
  { label: '心理独白', icon: MessageSquareQuote, prompt: '深入挖掘主角当前的潜意识动机与复杂心理活动' },
  { label: '生动交锋', icon: Theater, prompt: '展开一段性格鲜明、带有言外之意的交锋对白' },
  { label: '伏笔线索', icon: Puzzle, prompt: '在此处巧妙埋下一处不易察觉但至关重要的线索' },
];

const TABS = [
  { id: 'chat', label: '助手', icon: Bot },
  { id: 'axioms', label: '设定', icon: ScrollText },
  { id: 'characters', label: '角色', icon: Users },
  { id: 'audit', label: '排查', icon: ShieldAlert },
] as const;

export const PiAgentPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'chat' | 'axioms' | 'characters' | 'audit'>('chat');
  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const {
    currentProject,
    characters,
    createAxiom,
    toggleAxiomScope,
    toggleCharacterScope,
    setIsSettingsOpen,
  } = useProjectStore();
  const { workspaces, activeWorkspaceId } = useWorkspaceStore();
  const { activeNode } = useOutlineStore();
  const { insertTextToEditor, blocks } = useEditorStore();
  const {
    isGenerating,
    isAuditing,
    auditContent,
    messages,
    violations,
    generateCowrite,
    clearViolations,
    activeProvider,
    activeModelId,
    setActiveModel,
  } = useAgentStore();
  const { toggleRightSidebar, isWritingStylePanelOpen, setIsWritingStylePanelOpen } = useUIStore();

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];
  const activeWritingStyle =
    (typeof activeWorkspace?.settings === 'string'
      ? JSON.parse(activeWorkspace.settings || '{}')?.writingStyle
      : activeWorkspace?.settings?.writingStyle) || currentProject?.settings?.writingStyle;

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isCustomModelInput, setIsCustomModelInput] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider(activeProvider || 'zai-coding-cn'));
  const [isSyncingModels, setIsSyncingModels] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  // 点击模型浮层外部自闭与 Esc 退出
  useEffect(() => {
    if (!isModelMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setIsModelMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModelMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModelMenuOpen]);

  // 计算胶囊中显示的流派名称与短视角 (高信息密度，低认知负荷)
  const activeStylePresetTitle = useMemo(() => {
    if (!activeWritingStyle) return '自洽白描';
    const found = STYLE_PRESETS.find(
      (p) => p.profile.tone === activeWritingStyle.tone || p.name === activeWritingStyle.tone
    );
    if (found) return found.name.replace(/流$/, '').slice(0, 4);
    if (activeWritingStyle.tone) {
      return activeWritingStyle.tone.split('，')[0].split(',')[0].slice(0, 4);
    }
    return '自洽白描';
  }, [activeWritingStyle]);

  const povShortLabel = useMemo(() => {
    if (activeWritingStyle?.pov === 'first_person') return '第一人称';
    if (activeWritingStyle?.pov === 'third_omniscient') return '全知';
    return '限知';
  }, [activeWritingStyle?.pov]);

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

  useEffect(() => {
    loadModelsForProvider(activeProvider);
  }, [activeProvider]);

  const handleSyncModels = async () => {
    setIsSyncingModels(true);
    try {
      const res = await window.api.byok.fetchRemoteModels(activeProvider);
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
      setIsSyncingModels(false);
    }
  };

  const activeModelMeta =
    models.find((m) => m.id === activeModelId) ||
    findModelMeta(activeProvider, activeModelId);

  const [newAxiomTitle, setNewAxiomTitle] = useState('');
  const [newAxiomContent, setNewAxiomContent] = useState('');
  const [newAxiomCategory, setNewAxiomCategory] = useState('power');
  const [newAxiomScope, setNewAxiomScope] = useState<'project' | 'universe'>('project');
  const [isAddingAxiom, setIsAddingAxiom] = useState(false);
  const [selectedAxiomCategory, setSelectedAxiomCategory] = useState<string>('all');
  const [axiomSearchQuery, setAxiomSearchQuery] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 流式输出或消息增加时自动吸底滚动
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleSendMessage = async () => {
    if (!inputText.trim()) return;
    const prompt = inputText.trim();
    setInputText('');
    await generateCowrite(currentProject?.id || '', activeNode?.id || '', prompt);
  };

  const handleRegenerate = async (msgIndex: number) => {
    if (isGenerating) return;
    let prevUserPrompt = '';
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user') {
        prevUserPrompt = messages[i].content;
        break;
      }
    }
    const promptToUse = prevUserPrompt || '请基于前文剧情，换一个角度重新推演接下来的发展';
    showToast('正在重新推演剧情分支...', 'info');
    await generateCowrite(currentProject?.id || '', activeNode?.id || '', promptToUse);
  };

  const handleCreateAxiom = async () => {
    if (!newAxiomTitle.trim() || !newAxiomContent.trim()) return;
    await createAxiom(newAxiomTitle.trim(), newAxiomContent.trim(), newAxiomCategory, newAxiomScope);
    showToast(`世界观公理【${newAxiomTitle.trim()}】已建立（${newAxiomScope === 'universe' ? '宇宙共享' : '本作专属'}）`, 'success');
    setNewAxiomTitle('');
    setNewAxiomContent('');
    setIsAddingAxiom(false);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('已复制到剪贴板', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleInsertProse = (text: string) => {
    insertTextToEditor(`\n\n${text}\n\n`);
    showToast('已将内容插入正文光标处', 'success');
  };

  const handleClearViolations = () => {
    clearViolations();
    showToast('已清空所有设定排查报告', 'info');
  };

  const handleRunAudit = async () => {
    if (!currentProject) return;
    const fullText = blocks.map((b) => b.content).join('\n').trim();
    if (!fullText) {
      showToast('当前章节暂无正文内容可供排查', 'info');
      return;
    }
    showToast('正在排查世界观公理与在场人设一致性...', 'info');
    await auditContent(currentProject.id, fullText);
  };

  return (
    <aside className="w-full h-full border-l border-[#d4d4d8] dark:border-[#3F3F3F]/60 bg-white dark:bg-[#0A0B0B] flex flex-col select-none text-xs">
      {/* 顶部 Tab 切换与收起按钮 (统一 h-11 栏头高度) */}
      <div className="h-11 flex items-center border-b border-[#e4e4e7] dark:border-[#3F3F3F]/60 bg-[#EFEFEF]/50 dark:bg-[#141517]/90 px-2 gap-1 shrink-0 backdrop-blur-md">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-1.5 rounded-md font-medium transition relative z-10 flex items-center justify-center gap-1 text-[11px] cursor-pointer ${
                isActive
                  ? 'text-[#5671CB] dark:text-[#9cb1f7] font-semibold'
                  : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="activeTabPill"
                  className="absolute inset-0 bg-white dark:bg-[#1c1d21] border border-transparent dark:border-[#3F3F3F]/70 shadow-xs rounded-md -z-10"
                  transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                />
              )}
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.id === 'audit' && violations.length > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse ml-0.5" />
              )}
            </button>
          );
        })}

        <Tooltip content="收起伴写面板" shortcut="⌘+Shift+R" side="left">
          <button
            onClick={toggleRightSidebar}
            className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/50 rounded-md transition cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Tab 1: AI 伴写对话 */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden relative">
          {/* 顶部单行胶囊工具栏：左模型，右文风 (Refactoring UI 紧凑单行无遮挡设计) */}
          <div className="px-2.5 py-1.5 bg-zinc-50/80 dark:bg-zinc-900/60 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between gap-1.5 relative select-none">
            {/* 左侧：伴写大模型胶囊 */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsModelMenuOpen(!isModelMenuOpen);
                  setIsWritingStylePanelOpen(false);
                }}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100 transition truncate max-w-[155px] cursor-pointer"
                title="点击切换伴写模型"
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="truncate">{activeModelMeta?.name || activeModelId}</span>
                <ChevronDown
                  className={`w-3 h-3 text-zinc-400 shrink-0 transition-transform ${
                    isModelMenuOpen ? 'rotate-180 text-indigo-500' : ''
                  }`}
                />
              </button>

              {/* 模型快速切换悬浮卡片 (浮层设计，点击外部自闭，不挤压对话流) */}
              <AnimatePresence>
                {isModelMenuOpen && (
                  <motion.div
                    ref={modelMenuRef}
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="absolute top-full left-0 mt-1.5 z-40 w-[275px] bg-white dark:bg-[#16171b] border border-zinc-200/90 dark:border-zinc-800 rounded-xl p-3 space-y-2.5 text-xs shadow-xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      <span className="flex items-center gap-1">
                        <Sliders className="w-3 h-3 text-indigo-500" />
                        <span>伴写模型即时切换</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsModelMenuOpen(false)}
                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-[10px] cursor-pointer"
                      >
                        收起
                      </button>
                    </div>

                    <div>
                      <label className="block text-[10px] text-zinc-400 mb-0.5">服务商</label>
                      <select
                        value={activeProvider}
                        onChange={(e) => {
                          const newP = e.target.value;
                          const def = getDefaultModelForProvider(newP);
                          setActiveModel(newP, def);
                          setIsCustomModelInput(false);
                          setCustomModelInput('');
                        }}
                        className="w-full px-2 py-1 text-[11px] bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-indigo-500 font-medium text-zinc-800 dark:text-zinc-200"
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
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="text-[10px] text-zinc-400">模型</label>
                        <button
                          type="button"
                          onClick={handleSyncModels}
                          disabled={isSyncingModels}
                          className="inline-flex items-center gap-0.5 text-[9px] text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50 cursor-pointer"
                          title="从服务商端点同步最新模型"
                        >
                          <RefreshCw className={`w-2 h-2 ${isSyncingModels ? 'animate-spin' : ''}`} />
                          <span>{isSyncingModels ? '同步中' : '同步模型'}</span>
                        </button>
                      </div>
                      <select
                        value={isCustomModelInput ? '__custom__' : activeModelId}
                        onChange={(e) => {
                          if (e.target.value === '__custom__') {
                            setIsCustomModelInput(true);
                          } else {
                            setIsCustomModelInput(false);
                            setActiveModel(activeProvider, e.target.value);
                          }
                        }}
                        className="w-full px-2 py-1 text-[11px] bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:border-indigo-500 font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        {models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.tag ? `[${m.tag}]` : m.reasoning ? '[思维链]' : ''}
                          </option>
                        ))}
                        {!isCustomModelInput && activeModelId && !models.some((m) => m.id === activeModelId) && (
                          <option value={activeModelId}>
                            {activeModelId} (当前已选)
                          </option>
                        )}
                        <option value="__custom__">✏️ 自定义输入模型...</option>
                      </select>
                    </div>

                    {isCustomModelInput && (
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={customModelInput}
                          onChange={(e) => setCustomModelInput(e.target.value)}
                          placeholder="输入自定义模型 ID"
                          className="flex-1 px-2 py-1 text-xs border border-indigo-300 dark:border-indigo-700 rounded-lg bg-white dark:bg-zinc-900 font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500 text-zinc-800 dark:text-zinc-200"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (customModelInput.trim()) {
                              setActiveModel(activeProvider, customModelInput.trim());
                              setIsModelMenuOpen(false);
                              showToast(`已切换至自定义模型: ${customModelInput.trim()}`, 'success');
                            }
                          }}
                          className="btn-lively-primary px-3 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                        >
                          确认
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* 右侧：宇宙文风与叙事视角胶囊 */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsWritingStylePanelOpen(!isWritingStylePanelOpen);
                  setIsModelMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 hover:text-[#5671CB] dark:hover:text-[#9cb1f7] transition truncate max-w-[155px] cursor-pointer"
                title="点击微调当前宇宙文风与叙事视角"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#5671CB] shrink-0" />
                <span className="truncate">{activeStylePresetTitle} · {povShortLabel}</span>
                <ChevronDown
                  className={`w-3 h-3 text-zinc-400 shrink-0 transition-transform ${
                    isWritingStylePanelOpen ? 'rotate-180 text-[#5671CB]' : ''
                  }`}
                />
              </button>

              {/* 宇宙文风悬浮卡片 (Refactoring UI 悬浮无阻断设计，点击外部自闭) */}
              <WritingStylePanel
                isOpen={isWritingStylePanelOpen}
                onClose={() => setIsWritingStylePanelOpen(false)}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
            {/* 未打开作品时的灵感导引卡片 */}
            {!currentProject && (
              <div className="p-3.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-xl space-y-2 mb-2 shadow-2xs">
                <div className="flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100 font-bold text-xs">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />
                  <span>筑界写作助手 · 随身创作智囊已就绪</span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  当前处于自由构思模式。你可以向助手咨询题材脑洞、故事走向或世界观设定，随时开启全新篇章：
                </p>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => useProjectStore.getState().setIsWizardOpen(true)}
                    className="btn-primary px-3 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>一句话智能创世</span>
                  </button>
                  <button
                    onClick={() => useProjectStore.getState().createBlankProject('未命名小说', 'novel')}
                    className="btn-secondary px-3 py-1 rounded-md text-[10px] font-medium cursor-pointer"
                  >
                    + 新建空白作品
                  </button>
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[95%] p-3 rounded-xl leading-relaxed whitespace-pre-wrap text-xs ${
                    m.role === 'user'
                      ? 'bg-[#5671CB] text-white dark:bg-[#5671CB] dark:text-white rounded-br-none shadow-2xs font-normal'
                      : 'bg-zinc-100 dark:bg-[#141517] text-zinc-900 dark:text-zinc-100 rounded-bl-none border border-zinc-200/70 dark:border-[#3F3F3F]/70'
                  }`}
                >
                  {m.content}
                </div>

                {/* Assistant 消息操作栏：采纳插入/以此创世 + 复制 + 重新推演 */}
                {m.role === 'assistant' && m.id !== 'init' && (
                  <div className="flex items-center gap-2 mt-1.5 px-1 text-[11px] text-zinc-400">
                    {currentProject ? (
                      <button
                        onClick={() => handleInsertProse(m.content)}
                        className="hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1 transition font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer"
                        title="插入到当前光标所在正文位置"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        <span>插入正文</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => useProjectStore.getState().setIsWizardOpen(true)}
                        className="hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1 transition font-medium text-zinc-600 dark:text-zinc-400 cursor-pointer"
                        title="基于此灵感开启一句话创世向导"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>以此创世</span>
                      </button>
                    )}
                    <span>·</span>
                    <button
                      onClick={() => handleCopy(m.id, m.content)}
                      className="hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1 transition cursor-pointer"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span className="text-emerald-500">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>复制</span>
                        </>
                      )}
                    </button>
                    <span>·</span>
                    <button
                      onClick={() => handleRegenerate(messages.indexOf(m))}
                      disabled={isGenerating}
                      className="hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center gap-1 transition disabled:opacity-40 cursor-pointer"
                      title="换一个角度重新推演此段剧情"
                    >
                      <RotateCw className={`w-3 h-3 ${isGenerating ? 'animate-spin' : ''}`} />
                      <span>重新推演</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
            {isGenerating && (
              <div className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300 p-2 text-[11px] animate-pulse">
                <Sparkles className="w-3.5 h-3.5 animate-spin text-zinc-900 dark:text-zinc-100" />
                <span>写作助手正在推演剧情...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 快捷灵感芯片槽 */}
          <div className="px-2 py-1.5 border-t border-zinc-200/80 dark:border-[#3F3F3F]/60 bg-zinc-50/70 dark:bg-[#141517]/80 overflow-x-auto flex items-center gap-1.5 scrollbar-none text-[10px]">
            {INSPIRATION_CHIPS.map((chip) => {
              const Icon = chip.icon;
              return (
                <motion.button
                  key={chip.label}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setInputText(chip.prompt)}
                  className="px-2.5 py-1 rounded-md bg-white dark:bg-[#1c1d21] border border-zinc-200/80 dark:border-[#3F3F3F]/70 hover:border-[#5671CB] hover:text-[#5671CB] dark:hover:border-[#5671CB] dark:hover:text-[#8fa2eb] text-zinc-700 dark:text-zinc-300 transition shrink-0 whitespace-nowrap shadow-2xs flex items-center gap-1 font-medium cursor-pointer"
                >
                  <Icon className="w-3 h-3 text-zinc-500 group-hover:text-[#5671CB] shrink-0" />
                  <span>{chip.label}</span>
                </motion.button>
              );
            })}
          </div>

          {/* 输入框与发送按钮 */}
          <div className="p-2.5 border-t border-zinc-200/80 dark:border-[#3F3F3F]/60 bg-zinc-50/50 dark:bg-[#141517]/90">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendMessage();
                }}
                disabled={isGenerating}
                placeholder="输入创作需求或情节构想 (Enter 发送)..."
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-[#0A0B0B] border border-zinc-200 dark:border-[#3F3F3F] rounded-md focus:outline-none focus:ring-1 focus:ring-[#5671CB]"
              />
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleSendMessage}
                disabled={isGenerating || !inputText.trim()}
                className="btn-primary px-3.5 py-1.5 rounded-lg font-medium disabled:opacity-50 transition shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>推演</span>
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: 世界观设定库 */}
      {activeTab === 'axioms' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {!currentProject ? (
            <div className="p-8 text-center text-zinc-400 space-y-3">
              <ScrollText className="w-10 h-10 text-zinc-400 mx-auto opacity-70" />
              <p className="font-semibold text-zinc-700 dark:text-zinc-300 text-xs">未打开具体作品</p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                世界观设定用于保障故事世界、力量法则与逻辑严谨一致。请先在左侧选择或新建作品。
              </p>
              <button
                onClick={() => useProjectStore.getState().createBlankProject('未命名小说', 'novel')}
                className="btn-primary px-3 py-1.5 rounded-md text-xs font-semibold shadow-xs transition cursor-pointer"
              >
                新建空白作品
              </button>
            </div>
          ) : (
            <>
              <div className="flex justify-between items-center">
                <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
                  核心世界设定
                </span>
                <button
                  onClick={() => setIsAddingAxiom(!isAddingAxiom)}
                  className="text-zinc-800 dark:text-zinc-200 font-semibold hover:underline text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增</span>
                </button>
              </div>

          {/* 设定搜索与分类过滤 */}
          <div className="space-y-1.5 pb-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="搜索世界设定..."
                value={axiomSearchQuery}
                onChange={(e) => setAxiomSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1 text-xs bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-md outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-100"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[10px]">
              {['all', 'power', 'physics', 'geography', 'society', 'constraint'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedAxiomCategory(cat)}
                  className={`px-2 py-0.5 rounded-md transition shrink-0 cursor-pointer ${
                    selectedAxiomCategory === cat
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {cat === 'all' ? '全部' : CATEGORY_MAP[cat]?.label || cat}
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence>
            {isAddingAxiom && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 space-y-2 overflow-hidden shadow-2xs"
              >
                <input
                  type="text"
                  placeholder="设定名称 (如: 魔法能量守恒)"
                  value={newAxiomTitle}
                  onChange={(e) => setNewAxiomTitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-100"
                />
                <textarea
                  rows={2}
                  placeholder="具体不可违背的法则、设定细节或限制条件..."
                  value={newAxiomContent}
                  onChange={(e) => setNewAxiomContent(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs resize-none outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-100"
                />
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={newAxiomCategory}
                      onChange={(e) => setNewAxiomCategory(e.target.value)}
                      className="px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 font-medium"
                    >
                      <option value="power">力量体系</option>
                      <option value="physics">物理法则</option>
                      <option value="geography">地理空间</option>
                      <option value="society">社会阶层</option>
                      <option value="constraint">行为红线</option>
                    </select>
                    <select
                      value={newAxiomScope}
                      onChange={(e) => setNewAxiomScope(e.target.value as any)}
                      className="px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-medium"
                    >
                      <option value="project">📖 本书专属</option>
                      <option value="universe">🌌 宇宙共享</option>
                    </select>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setIsAddingAxiom(false)}
                      className="px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 rounded-md cursor-pointer"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleCreateAxiom}
                      className="btn-primary px-3 py-1 rounded-md text-xs font-medium cursor-pointer"
                    >
                      保存
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {currentProject?.axioms && currentProject.axioms.length > 0 ? (
            currentProject.axioms
              .filter((ax) => {
                const matchCat =
                  selectedAxiomCategory === 'all' || ax.category === selectedAxiomCategory;
                const matchSearch =
                  !axiomSearchQuery ||
                  ax.title.toLowerCase().includes(axiomSearchQuery.toLowerCase()) ||
                  ax.content.toLowerCase().includes(axiomSearchQuery.toLowerCase());
                return matchCat && matchSearch;
              })
              .map((ax, idx) => {
                const catInfo = CATEGORY_MAP[ax.category] || CATEGORY_MAP.custom;
                return (
                  <div
                    key={ax.id}
                    className="p-3 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700/60 space-y-1.5 hover:shadow-xs transition"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-bold text-gray-800 dark:text-gray-200 truncate">
                          {idx + 1}. {ax.title}
                        </span>
                        {ax.scope === 'universe' ? (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 font-semibold border border-purple-200 dark:border-purple-800 shrink-0">
                            🌌 宇宙共享
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 font-medium shrink-0">
                            📖 本作专属
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${catInfo.color}`}>
                        {catInfo.label}
                      </span>
                    </div>
                    <p className="text-gray-600 dark:text-gray-400 leading-relaxed text-[11px]">
                      {ax.content}
                    </p>
                    <div className="flex justify-between items-center pt-1 border-t border-gray-100 dark:border-gray-700/40">
                      <button
                        onClick={() => toggleAxiomScope(ax.id)}
                        className="text-[10px] text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition cursor-pointer"
                        title={ax.scope === 'universe' ? '降级为仅本书生效' : '升格为当前宇宙所有作品共享'}
                      >
                        {ax.scope === 'universe' ? '转为本书专属' : '升为宇宙共享'}
                      </button>
                      <button
                        onClick={() =>
                          insertTextToEditor(`\n【公理约束：${ax.title}】${ax.content}\n`)
                        }
                        className="text-[10px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        <span>引用至正文</span>
                      </button>
                    </div>
                  </div>
                );
              })
          ) : (
            <div className="text-center text-zinc-400 p-6 text-xs">暂无公理设定</div>
          )}
            </>
          )}
        </div>
      )}

      {/* Tab 3: 角色卡片 */}
      {activeTab === 'characters' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {!currentProject ? (
            <div className="p-8 text-center text-zinc-400 space-y-3">
              <Users className="w-10 h-10 text-zinc-400 mx-auto opacity-70" />
              <p className="font-semibold text-zinc-700 dark:text-zinc-300 text-xs">未打开具体作品</p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                记录登场角色的性格、外貌特征与背景故事。进入作品后即可管理。
              </p>
            </div>
          ) : (
            <>
              <div className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold">
                登场人物档案
              </div>
          {characters.map((char) => (
            <div
              key={char.id}
              className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/60 space-y-2 hover:shadow-xs transition"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1.5">
                  <User className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
                  <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    {char.name}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {char.scope === 'universe' ? (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold border border-zinc-300 dark:border-zinc-600 shrink-0">
                      🌌 宇宙共享
                    </span>
                  ) : (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-medium shrink-0">
                      📖 本作专属
                    </span>
                  )}
                  <button
                    onClick={() => toggleCharacterScope(char.id)}
                    title={char.scope === 'universe' ? '降级为仅本书专属角色' : '提升为当前宇宙跨书共享人物'}
                    className="text-[9px] px-1 py-0.5 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 font-medium transition cursor-pointer shrink-0"
                  >
                    {char.scope === 'universe' ? '转专属' : '升共享'}
                  </button>
                  <button
                    onClick={() => insertTextToEditor(` @${char.name} `)}
                    title="在当前光标处提及该角色"
                    className="text-[10px] px-2 py-0.5 bg-zinc-100 dark:bg-zinc-700/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 rounded-full font-medium transition flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>提及</span>
                  </button>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-200/80 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold">
                    {char.role === 'protagonist' ? '主角' : '配角'}
                  </span>
                </div>
              </div>
              <p className="text-zinc-600 dark:text-zinc-400 text-[11px] leading-relaxed">
                {char.summary}
              </p>
              {char.visualAnchorPrompt && (
                <div className="p-2.5 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="flex justify-between items-center">
                    <div className="text-[10px] text-zinc-400 font-semibold flex items-center gap-1 font-mono uppercase">
                      <Sparkles className="w-3 h-3 text-zinc-500" />
                      <span>视觉生图锚点 Prompt:</span>
                    </div>
                    <button
                      onClick={() => handleCopy(char.id, char.visualAnchorPrompt!)}
                      className="text-[10px] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 font-medium flex items-center gap-0.5 cursor-pointer"
                    >
                      {copiedId === char.id ? (
                        <>
                          <Check className="w-2.5 h-2.5 text-emerald-500" />
                          <span className="text-emerald-500">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-2.5 h-2.5" />
                          <span>复制</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="font-mono text-[10px] text-zinc-800 dark:text-zinc-200 break-words bg-zinc-50 dark:bg-zinc-800/80 p-2 rounded-md border border-zinc-200/70 dark:border-zinc-700/60 leading-relaxed">
                    {char.visualAnchorPrompt}
                  </div>
                </div>
              )}
            </div>
          ))}
          {characters.length === 0 && (
            <div className="text-center text-gray-400 p-6">暂无角色卡片</div>
          )}
            </>
          )}
        </div>
      )}

      {/* Tab 4: 人设与设定审查报告 (依据 Refactoring UI 全面升级) */}
      {activeTab === 'audit' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {!currentProject ? (
            <div className="p-8 text-center text-zinc-400 space-y-3">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto opacity-70" />
              <p className="font-semibold text-zinc-700 dark:text-zinc-300 text-xs">设定一致性审查就绪</p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                进入具体作品编辑时，助手将依据 L0 世界公理与 L1 角色档案实时审查吃书与性格矛盾。
              </p>
            </div>
          ) : (
            <>
              {/* 审查顶栏与即时触发操作 */}
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-zinc-100 dark:border-zinc-800/60">
                <div>
                  <span className="text-zinc-700 dark:text-zinc-300 text-xs font-semibold">
                    设定与人设审查
                  </span>
                  <p className="text-[10px] text-zinc-400">核对公理吃书与人设偏离</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {violations.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearViolations}
                      className="px-2 py-1 text-zinc-400 hover:text-rose-500 text-[11px] flex items-center gap-1 transition cursor-pointer"
                      title="清空当前审查报告"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>清空</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRunAudit}
                    disabled={isAuditing}
                    className="btn-studio-primary px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${isAuditing ? 'animate-spin' : ''}`} />
                    <span>{isAuditing ? '审查中...' : '审查本章'}</span>
                  </button>
                </div>
              </div>

              {/* 审查中动态脉冲卡片 */}
              {isAuditing && (
                <div className="p-3.5 bg-zinc-50 dark:bg-zinc-850/60 border border-zinc-200/80 dark:border-zinc-800 rounded-xl flex items-center gap-3 animate-pulse">
                  <div className="w-8 h-8 rounded-lg bg-[#5671CB]/10 flex items-center justify-center text-[#5671CB] shrink-0">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  </div>
                  <div className="text-xs">
                    <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                      正在逐句审查世界观公理与在场人物...
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5">
                      严格检索战力浮动、性格漂移与逻辑冲突
                    </div>
                  </div>
                </div>
              )}

              {/* 审查结果列表 */}
              {!isAuditing && violations.length === 0 ? (
                <div className="p-8 text-center text-zinc-400 space-y-3">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center mx-auto text-emerald-500">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="font-semibold text-zinc-700 dark:text-zinc-300 text-xs">
                      设定完全自洽 · 暂无冲突
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      未发现违背世界法则或角色性格底线的语句
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunAudit}
                    className="text-xs text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium cursor-pointer"
                  >
                    重新排查当前章节 ➔
                  </button>
                </div>
              ) : !isAuditing && (
                <div className="space-y-2.5">
                  <div className="text-[11px] text-zinc-500 px-0.5 flex items-center justify-between">
                    <span>
                      共发现 <strong className="text-zinc-800 dark:text-zinc-200">{violations.length}</strong> 处潜在冲突建议
                    </span>
                    <span className="text-[10px] text-zinc-400 truncate max-w-[120px]">
                      {activeNode?.title || '当前章节'}
                    </span>
                  </div>

                  {violations.map((v, idx) => (
                    <div
                      key={idx}
                      className="bg-white dark:bg-[#16171b] border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-3.5 space-y-2.5 shadow-xs border-l-3 border-l-[#5671CB]"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>{v.type === 'axiom' ? '世界公理冲突' : '角色人设偏离'}</span>
                        </div>
                        <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-medium">
                          {v.type === 'axiom' ? 'L0 法则' : 'L1 性格'}
                        </span>
                      </div>

                      <p className="text-zinc-700 dark:text-zinc-300 text-[11.5px] leading-relaxed">
                        {v.message}
                      </p>

                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-850/60 p-2 rounded-lg border border-zinc-100 dark:border-zinc-800">
                        <span className="font-semibold text-zinc-600 dark:text-zinc-300">依据设定: </span>
                        <span>{v.rule}</span>
                      </div>

                      <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 p-2.5 rounded-lg flex items-start justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>修复建议</span>
                          </div>
                          <p className="text-emerald-900 dark:text-emerald-200 text-[11px] leading-relaxed">
                            {v.suggestion}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleInsertProse(v.suggestion)}
                          className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0 shadow-2xs transition cursor-pointer"
                        >
                          采纳
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
};

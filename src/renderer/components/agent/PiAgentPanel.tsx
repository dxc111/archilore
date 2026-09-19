// ============================================================================
// ArchiLore — Pi Agent 伴写助手 & 世界观资产面板 (Motion + Lucide 矢量重塑版)
// 包含物理弹簧 Tab 滑动指示器、矢量精密图标、微交互手感与深度自适应
// ============================================================================

import React, { useState, useRef, useEffect } from 'react';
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
  { id: 'chat', label: '伴写', icon: Bot },
  { id: 'axioms', label: '公理', icon: ScrollText },
  { id: 'characters', label: '角色', icon: Users },
  { id: 'audit', label: '审计', icon: ShieldAlert },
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
  } = useProjectStore();
  const { activeNode } = useOutlineStore();
  const { insertTextToEditor } = useEditorStore();
  const {
    isGenerating,
    messages,
    violations,
    generateCowrite,
    clearViolations,
    activeProvider,
    activeModelId,
    setActiveModel,
  } = useAgentStore();
  const { toggleRightSidebar } = useUIStore();

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isCustomModelInput, setIsCustomModelInput] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider(activeProvider || 'zai-coding-cn'));
  const [isSyncingModels, setIsSyncingModels] = useState(false);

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
    showToast('已清空所有设定违规警告', 'info');
  };

  return (
    <aside className="w-full h-full border-l border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col select-none text-xs">
      {/* 顶部 Tab 切换与收起按钮 (带 Spring 物理滑动指示器) */}
      <div className="flex items-center border-b border-gray-200 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/40 p-1 gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-1.5 rounded-md font-semibold transition relative z-10 flex items-center justify-center gap-1 text-[11px] ${
                isActive
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="activeTabPill"
                  className="absolute inset-0 bg-white dark:bg-gray-800 shadow-sm rounded-md -z-10"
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
            className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-200/50 dark:hover:bg-gray-700/50 rounded transition"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Tab 1: AI 伴写对话 */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col h-full overflow-hidden relative">
          {/* 顶部模型状态条与快速切换胶囊 */}
          <div className="px-3 py-1.5 bg-gray-50/90 dark:bg-gray-800/40 border-b border-gray-200/60 dark:border-gray-800/60 flex items-center justify-between">
            <button
              onClick={() => setIsModelMenuOpen(!isModelMenuOpen)}
              className="flex items-center gap-1.5 text-left text-[11px] font-medium text-gray-700 dark:text-gray-300 hover:text-sky-600 dark:hover:text-sky-400 transition truncate max-w-[210px]"
            >
              <Cpu className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span className="truncate">{activeModelMeta?.name || activeModelId}</span>
              <ChevronDown
                className={`w-3 h-3 text-gray-400 shrink-0 transition-transform ${
                  isModelMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <div className="flex items-center gap-1 shrink-0">
              {activeModelMeta?.reasoning && (
                <span className="px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 text-[9px] font-medium flex items-center gap-0.5">
                  <BrainCircuit className="w-2.5 h-2.5" />
                  <span>思维链</span>
                </span>
              )}
              {activeModelMeta?.contextWindow && activeModelMeta.contextWindow >= 500000 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 text-[9px] font-medium">
                  1M
                </span>
              )}
            </div>
          </div>

          {/* 模型快速切换面板 */}
          <AnimatePresence>
            {isModelMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 p-3 space-y-2 text-xs shadow-lg overflow-hidden z-20"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                  <span className="flex items-center gap-1">
                    <Sliders className="w-3 h-3 text-sky-500" />
                    <span>伴写模型即时切换</span>
                  </span>
                  <button
                    onClick={() => setIsModelMenuOpen(false)}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-[10px]"
                  >
                    收起
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] text-gray-500 mb-0.5">服务商</label>
                  <select
                    value={activeProvider}
                    onChange={(e) => {
                      const newP = e.target.value;
                      const def = getDefaultModelForProvider(newP);
                      setActiveModel(newP, def);
                      setIsCustomModelInput(false);
                      setCustomModelInput('');
                    }}
                    className="w-full px-2 py-1 text-[11px] bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none font-medium"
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
                    <label className="text-[10px] text-gray-500">模型</label>
                    <button
                      type="button"
                      onClick={handleSyncModels}
                      disabled={isSyncingModels}
                      className="inline-flex items-center gap-0.5 text-[9px] text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-50"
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
                    className="w-full px-2 py-1 text-[11px] bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none font-medium"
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
                      className="flex-1 px-2 py-1 text-xs border border-sky-300 dark:border-sky-700 rounded-lg bg-white dark:bg-gray-800 font-mono"
                    />
                    <button
                      onClick={() => {
                        if (customModelInput.trim()) {
                          setActiveModel(activeProvider, customModelInput.trim());
                          setIsModelMenuOpen(false);
                          showToast(`已切换至自定义模型: ${customModelInput.trim()}`, 'success');
                        }
                      }}
                      className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-medium"
                    >
                      确认
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
            {/* 未打开作品时的灵感导引卡片 */}
            {!currentProject && (
              <div className="p-3 bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/60 rounded-2xl space-y-2 mb-2 shadow-xs">
                <div className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-bold text-xs">
                  <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                  <span>筑界伴写 · 随身创世智囊已就绪</span>
                </div>
                <p className="text-[11px] text-gray-600 dark:text-gray-400 leading-relaxed">
                  当前处于大厅自由构思模式。你可以直接向我咨询题材脑洞、世界观公理或设定体系，随时开启全新篇章：
                </p>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => useProjectStore.getState().setIsWizardOpen(true)}
                    className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[10px] font-semibold flex items-center gap-1 shadow-xs transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>一句话智能创世</span>
                  </button>
                  <button
                    onClick={() => useProjectStore.getState().createBlankProject('未命名小说', 'novel')}
                    className="px-2.5 py-1 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 rounded-lg text-[10px] font-medium transition"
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
                  className={`max-w-[95%] p-3 rounded-2xl leading-relaxed whitespace-pre-wrap text-xs ${
                    m.role === 'user'
                      ? 'bg-sky-600 text-white rounded-br-none shadow-xs'
                      : 'bg-gray-100 dark:bg-gray-800/90 text-gray-800 dark:text-gray-200 rounded-bl-none border border-gray-200/50 dark:border-gray-700/50'
                  }`}
                >
                  {m.content}
                </div>

                {/* Assistant 消息操作栏：采纳插入/以此创世 + 复制 + 重新推演 */}
                {m.role === 'assistant' && m.id !== 'init' && (
                  <div className="flex items-center gap-2 mt-1.5 px-1 text-[11px] text-gray-400">
                    {currentProject ? (
                      <button
                        onClick={() => handleInsertProse(m.content)}
                        className="hover:text-sky-600 dark:hover:text-sky-400 flex items-center gap-1 transition font-medium text-sky-600 dark:text-sky-400"
                        title="插入到当前光标所在正文位置"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        <span>插入正文</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => useProjectStore.getState().setIsWizardOpen(true)}
                        className="hover:text-sky-600 dark:hover:text-sky-400 flex items-center gap-1 transition font-medium text-sky-600 dark:text-sky-400"
                        title="基于此灵感开启一句话创世向导"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>以此创世</span>
                      </button>
                    )}
                    <span>·</span>
                    <button
                      onClick={() => handleCopy(m.id, m.content)}
                      className="hover:text-gray-600 dark:hover:text-gray-200 flex items-center gap-1 transition"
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
                      className="hover:text-sky-600 dark:hover:text-sky-400 flex items-center gap-1 transition disabled:opacity-40"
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
              <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 p-2 text-[11px] animate-pulse">
                <Sparkles className="w-3.5 h-3.5 animate-spin" />
                <span>Pi Agent 微内核正在推演剧情...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* 快捷灵感芯片槽 (Spring 微缩放微交互) */}
          <div className="px-2 py-1.5 border-t border-gray-100 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/70 overflow-x-auto flex items-center gap-1.5 scrollbar-none text-[10px]">
            {INSPIRATION_CHIPS.map((chip) => {
              const Icon = chip.icon;
              return (
                <motion.button
                  key={chip.label}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setInputText(chip.prompt)}
                  className="px-2.5 py-1 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 transition shrink-0 whitespace-nowrap shadow-xs flex items-center gap-1 font-medium"
                >
                  <Icon className="w-3 h-3 text-sky-500 shrink-0" />
                  <span>{chip.label}</span>
                </motion.button>
              );
            })}
          </div>

          {/* 输入框与发送按钮 */}
          <div className="p-2.5 border-t border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/60">
            <div className="flex gap-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendMessage();
                }}
                disabled={isGenerating}
                placeholder="指示 Pi Agent 推进剧情 (Enter 发送)..."
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleSendMessage}
                disabled={isGenerating || !inputText.trim()}
                className="px-3.5 py-1.5 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-500 disabled:opacity-50 transition shadow-xs shrink-0 flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>推演</span>
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: L0 世界观绝对公理 */}
      {activeTab === 'axioms' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {!currentProject ? (
            <div className="p-8 text-center text-gray-400 space-y-3">
              <ScrollText className="w-10 h-10 text-sky-500 mx-auto opacity-70" />
              <p className="font-semibold text-gray-700 dark:text-gray-300 text-xs">未绑定具体作品公理库</p>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                L0 绝对法则用于制约大模型幻想与战力崩坏。请先在左侧作品库选择或新建一部作品。
              </p>
              <button
                onClick={() => useProjectStore.getState().createBlankProject('未命名小说', 'novel')}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold shadow-xs transition"
              >
                新建空白作品
              </button>
            </div>
          ) : (
            <>
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-[11px] uppercase font-semibold">
                  L0 绝对法则 (Prompt Caching 命中)
                </span>
                <button
                  onClick={() => setIsAddingAxiom(!isAddingAxiom)}
                  className="text-sky-600 font-bold hover:underline text-xs flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增</span>
                </button>
              </div>

          {/* 公理搜索与分类过滤 */}
          <div className="space-y-1.5 pb-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder="搜索公理与法则..."
                value={axiomSearchQuery}
                onChange={(e) => setAxiomSearchQuery(e.target.value)}
                className="w-full pl-8 pr-2.5 py-1 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-sky-500"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[10px]">
              {['all', 'power', 'physics', 'geography', 'society', 'constraint'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedAxiomCategory(cat)}
                  className={`px-2 py-0.5 rounded-full transition shrink-0 ${
                    selectedAxiomCategory === cat
                      ? 'bg-sky-500 text-white font-medium'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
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
                className="p-2.5 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2 overflow-hidden"
              >
                <input
                  type="text"
                  placeholder="公理名称 (如: 魔法能量守恒)"
                  value={newAxiomTitle}
                  onChange={(e) => setNewAxiomTitle(e.target.value)}
                  className="w-full px-2 py-1 bg-white dark:bg-gray-900 border rounded text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="具体不可逾越的规则与代价限制..."
                  value={newAxiomContent}
                  onChange={(e) => setNewAxiomContent(e.target.value)}
                  className="w-full px-2 py-1 bg-white dark:bg-gray-900 border rounded text-xs resize-none"
                />
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={newAxiomCategory}
                      onChange={(e) => setNewAxiomCategory(e.target.value)}
                      className="px-1.5 py-1 text-xs border rounded bg-white dark:bg-gray-900"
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
                      className="px-1.5 py-1 text-xs border rounded bg-white dark:bg-gray-900 text-sky-600 font-medium"
                    >
                      <option value="project">📖 本书专属</option>
                      <option value="universe">🌌 宇宙共享</option>
                    </select>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setIsAddingAxiom(false)}
                      className="px-2 py-0.5 text-gray-500 hover:bg-gray-200 rounded"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleCreateAxiom}
                      className="px-2.5 py-0.5 bg-sky-600 text-white rounded font-medium"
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
                        className="text-[10px] text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 transition cursor-pointer"
                        title={ax.scope === 'universe' ? '降级为仅本书生效' : '升格为当前宇宙所有作品共享'}
                      >
                        {ax.scope === 'universe' ? '转为本书专属' : '升为宇宙共享'}
                      </button>
                      <button
                        onClick={() =>
                          insertTextToEditor(`\n【公理约束：${ax.title}】${ax.content}\n`)
                        }
                        className="text-[10px] text-sky-600 dark:text-sky-400 hover:underline font-medium flex items-center gap-1"
                      >
                        <ArrowDownToLine className="w-3 h-3" />
                        <span>引用至正文</span>
                      </button>
                    </div>
                  </div>
                );
              })
          ) : (
            <div className="text-center text-gray-400 p-6">暂无公理设定</div>
          )}
            </>
          )}
        </div>
      )}

      {/* Tab 3: 角色卡片 */}
      {activeTab === 'characters' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {!currentProject ? (
            <div className="p-8 text-center text-gray-400 space-y-3">
              <Users className="w-10 h-10 text-sky-500 mx-auto opacity-70" />
              <p className="font-semibold text-gray-700 dark:text-gray-300 text-xs">未绑定角色档案库</p>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                角色档案支撑在场人物动态上下文注入与视觉生图 Prompt 锚点。进入作品后即可管理。
              </p>
            </div>
          ) : (
            <>
              <div className="text-gray-400 text-[11px] uppercase font-semibold">
                出场人物档案 (L1 知识图谱)
              </div>
          {characters.map((char) => (
            <div
              key={char.id}
              className="p-3 bg-gray-50 dark:bg-gray-800/80 rounded-xl border border-gray-200 dark:border-gray-700/60 space-y-2 hover:shadow-xs transition"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-1.5">
                  <User className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  <span className="font-bold text-sm text-gray-900 dark:text-gray-100">
                    {char.name}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {char.scope === 'universe' ? (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 font-semibold border border-purple-200 dark:border-purple-800 shrink-0">
                      🌌 宇宙共享
                    </span>
                  ) : (
                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 font-medium shrink-0">
                      📖 本作专属
                    </span>
                  )}
                  <button
                    onClick={() => toggleCharacterScope(char.id)}
                    title={char.scope === 'universe' ? '降级为仅本书专属角色' : '提升为当前宇宙跨书共享人物'}
                    className="text-[9px] px-1 py-0.5 text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 font-medium transition cursor-pointer shrink-0"
                  >
                    {char.scope === 'universe' ? '转专属' : '升共享'}
                  </button>
                  <button
                    onClick={() => insertTextToEditor(` @${char.name} `)}
                    title="在当前光标处提及该角色"
                    className="text-[10px] px-2 py-0.5 bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-300 hover:bg-sky-100 rounded-full font-medium transition flex items-center gap-0.5"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>提及</span>
                  </button>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-300 font-semibold">
                    {char.role === 'protagonist' ? '主角' : '配角'}
                  </span>
                </div>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-[11px] leading-relaxed">
                {char.summary}
              </p>
              {char.visualAnchorPrompt && (
                <div className="p-2.5 bg-white dark:bg-gray-900 rounded-lg border border-gray-100 dark:border-gray-800 space-y-1">
                  <div className="flex justify-between items-center">
                    <div className="text-[10px] text-gray-400 font-semibold flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-purple-500" />
                      <span>视觉生图锚点 Prompt:</span>
                    </div>
                    <button
                      onClick={() => handleCopy(char.id, char.visualAnchorPrompt!)}
                      className="text-[10px] text-sky-600 hover:underline font-medium flex items-center gap-0.5"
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
                  <div className="font-mono text-[10px] text-sky-700 dark:text-sky-300 break-words bg-sky-50/50 dark:bg-sky-950/30 p-1.5 rounded">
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

      {/* Tab 4: 设定一致性审计报告 */}
      {activeTab === 'audit' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {!currentProject ? (
            <div className="p-8 text-center text-gray-400 space-y-3">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto opacity-70" />
              <p className="font-semibold text-gray-700 dark:text-gray-300 text-xs">设定一致性审计就绪</p>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                当前处于大厅模式。进入具体作品编辑时，Pi Agent 将实时扫描章节正文并拦截冲突设定。
              </p>
            </div>
          ) : (
            <>
              <div className="flex justify-between items-center">
                <span className="text-gray-400 text-[11px] uppercase font-semibold">
                  一致性冲突排查报告
                </span>
                {violations.length > 0 && (
                  <button
                    onClick={handleClearViolations}
                    className="text-gray-400 hover:text-rose-500 text-[11px] flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>清除报告</span>
                  </button>
                )}
              </div>

          {violations.length === 0 ? (
            <div className="p-8 text-center text-gray-400 space-y-2">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="font-medium text-gray-700 dark:text-gray-300">设定自洽无冲突</p>
              <p className="text-[11px]">未发现违反世界观公理、力量体系或人设底线的语句</p>
            </div>
          ) : (
            violations.map((v, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl space-y-2 shadow-xs"
              >
                <div className="flex items-center gap-1.5 text-red-700 dark:text-red-400 font-bold text-xs">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{v.type === 'axiom' ? '公理冲突越界' : '角色人设矛盾'}</span>
                </div>
                <p className="text-red-800 dark:text-red-200 font-medium text-[11px] leading-relaxed">
                  {v.message}
                </p>
                <div className="text-[10px] text-gray-600 dark:text-gray-400 bg-white/70 dark:bg-gray-900/70 p-2 rounded-lg">
                  <span className="font-semibold text-gray-700 dark:text-gray-200">
                    依据法则:
                  </span>{' '}
                  {v.rule}
                </div>
                <div className="text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 p-2 rounded-lg font-medium flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1">
                    <Sparkles className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                    <span>修复建议: {v.suggestion}</span>
                  </div>
                  <button
                    onClick={() => handleInsertProse(v.suggestion)}
                    className="text-emerald-700 dark:text-emerald-400 hover:underline flex-shrink-0 font-bold"
                  >
                    采纳 ➔
                  </button>
                </div>
              </div>
            ))
          )}
            </>
          )}
        </div>
      )}
    </aside>
  );
};

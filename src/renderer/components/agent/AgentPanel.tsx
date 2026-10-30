// ============================================================================
// Archilore — 伴写助手与设定面板
// 包含物理弹簧 Tab 滑动指示器、矢量精密图标、微交互手感与深度自适应
// ============================================================================

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot,
  ScrollText,
  Users,
  ShieldAlert,
  ShieldCheck,
  PanelRightClose,
  ArrowDownToLine,
  Copy,
  Check,
  RotateCw,
  Send,
  Square,
  Play,
  Pause,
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
  History,
  Compass,
  ListTree,
  Layers,
  MessageSquare,
  MapPin,
  Building,
  TreePine,
  Castle,
  Edit3,
  ExternalLink,
  Filter,
  Loader2,
} from 'lucide-react';
import { useAgentStore, type AgentChatMessage } from '../../stores/agent.store';
import { useProjectStore } from '../../stores/project.store';
import { ChapterReviewList } from './ChapterReviewList';
import { OutlineDraftList } from './OutlineDraftList';
import { MANUSCRIPT_LEAVES_NOTICE, bookPov, draftFailureNote, insertableDraft } from '@shared/manuscript-rules';
import { useLocationStore } from '../../stores/location.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useUIStore } from '../../stores/ui.store';
import { useNamingStore } from '../../stores/naming.store';
import { showToast } from '../../stores/toast.store';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';
import { Tooltip } from '../common/Tooltip';
import {
  getModelsForProvider,
  findModelMeta,
  type ModelMeta,
} from '@shared/models';
import { STYLE_PRESETS } from '@shared/style-presets';
import { WritingStylePanel } from './WritingStylePanel';
import { AgentActionMenu } from './AgentActionMenu';
import { CharacterProposalCard } from './CharacterProposalCard';
import { LocationProposalCard } from './LocationProposalCard';
import { ForeshadowConfirm, OutlineDeletionConfirm } from './PendingConfirmCard';
import type { LocationType, CharacterRole, Axiom, AxiomCategory, CowriteMessageMetadata } from '@shared/types/index.js';

function draftPaused(metadata: CowriteMessageMetadata | undefined, content: string): boolean {
  if (!metadata) return content.includes('创作者已暂停推演');
  if (metadata.isPaused === true) return true;
  const turn = metadata.turn;
  if (turn && typeof turn === 'object' && (turn as { status?: string }).status === 'paused') return true;
  return content.includes('创作者已暂停推演');
}

function turnError(message: AgentChatMessage): string {
  if (message.error) return message.error;
  const turn = message.metadata?.turn;
  if (!turn || typeof turn !== 'object' || !('status' in turn) || turn.status !== 'error') return '';
  return 'error' in turn && typeof turn.error === 'string' ? turn.error : '这次生成未完成';
}

const CATEGORY_MAP: Record<string, { label: string; color: string }> = {
  power: { label: '力量体系', color: 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400' },
  physics: { label: '物理法则', color: 'bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-blue-400' },
  geography: { label: '地理空间', color: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400' },
  society: { label: '社会阶层', color: 'bg-purple-50 text-purple-600 dark:bg-purple-950 dark:text-purple-400' },
  constraint: { label: '行为红线', color: 'bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400' },
  custom: { label: '世界设定', color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
};

const LOCATION_TYPE_MAP: Record<string, { label: string; color: string; icon: typeof Castle }> = {
  landmark: { label: '地标据点', color: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200 dark:border-amber-800', icon: Castle },
  interior: { label: '室内空间', color: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200 dark:border-blue-800', icon: Building },
  exterior: { label: '旷野险境', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800', icon: TreePine },
  realm: { label: '秘境位面', color: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400 border-purple-200 dark:border-purple-800', icon: Layers },
};

const ROLE_MAP: Record<string, { label: string; color: string }> = {
  protagonist: { label: '主角', color: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800' },
  antagonist: { label: '反派', color: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border-rose-200 dark:border-rose-800' },
  supporting: { label: '配角', color: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200 dark:border-blue-800' },
  minor: { label: '龙套', color: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700' },
};

const PROSE_INSPIRATION_CHIPS = [
  { label: '激化冲突', icon: Swords, prompt: '加快当前叙事节奏，引入突发危机或理念交锋' },
  { label: '环境渲染', icon: CloudRain, prompt: '丰富当前场景的光影细节、气味声效与压抑/神秘氛围' },
  { label: '心理独白', icon: MessageSquareQuote, prompt: '深入挖掘主角当前的潜意识动机与复杂心理活动' },
  { label: '生动交锋', icon: Theater, prompt: '展开一段性格鲜明、带有言外之意的交锋对白' },
  { label: '伏笔线索', icon: Puzzle, prompt: '在此处巧妙埋下一处不易察觉但至关重要的线索' },
];

const OUTLINE_INSPIRATION_CHIPS = [
  { label: '规划后续大纲', icon: ListTree, prompt: '请写出接下来 3 章的标题和梗概。这只是待确认的草案，不要直接改大纲。' },
  { label: '批量增加章节', icon: Plus, prompt: '请拟后续 3 章的标题和冲突。这只是待确认的草案，不要直接改大纲。' },
  { label: '创建新分卷', icon: Layers, prompt: '请拟下一个分卷的标题和开篇。这只是待确认的草案，不要直接改大纲。' },
  { label: '梳理主线节奏', icon: BrainCircuit, prompt: '请全面梳理当前大纲的主线冲突与节奏发展，分析高潮曲线与伏笔回收的合理性。' },
  { label: '世界观合规检查', icon: ShieldCheck, prompt: '审查当前作品大纲设计是否与世界观法则或主要人物性格底线存在矛盾或吃书风险。' },
];

const TABS = [
  { id: 'chat', label: '助手', icon: Bot },
  { id: 'axioms', label: '设定', icon: ScrollText },
  { id: 'characters', label: '角色', icon: Users },
  { id: 'locations', label: '场景', icon: MapPin },
  { id: 'audit', label: '核对', icon: ShieldAlert },
] as const;

export const AgentPanel: React.FC = () => {
  const [inputText, setInputText] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const {
    currentProject,
    characters,
    createAxiom,
    updateAxiom,
    deleteAxiom,
    toggleAxiomScope,
    toggleCharacterScope,
    deleteCharacter,
    openCreateCharacterModal,
    openEditCharacterModal,
    setIsEntityExtractorOpen,
    setIsSettingsOpen,
  } = useProjectStore();
  const {
    locations,
    deleteLocation,
    toggleLocationScope,
    openCreateLocationModal,
    openEditLocationModal,
  } = useLocationStore();
  const { workspaces, activeWorkspaceId } = useWorkspaceStore();
  const { activeNode, updateNode } = useOutlineStore();
  const { insertTextToEditor } = useEditorStore();
  const {
    isGenerating,
    messages,
    generateCowrite,
    activeProvider,
    activeModelId,
    setActiveModel,
    setActiveProvider,
    sessions,
    currentSessionId,
    loadSessions,
    selectSession,
    createSession,
    deleteSession,
    isHistoryOpen,
    setIsHistoryOpen,
    abortCowrite,
    resumeCowrite,
  } = useAgentStore();
  const {
    toggleRightSidebar,
    isWritingStylePanelOpen,
    setIsWritingStylePanelOpen,
    agentActiveTab: activeTab,
    setAgentActiveTab: setActiveTab,
  } = useUIStore();

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];
  const activeWritingStyle =
    (typeof activeWorkspace?.settings === 'string'
      ? JSON.parse(activeWorkspace.settings || '{}')?.writingStyle
      : activeWorkspace?.settings?.writingStyle) || currentProject?.settings?.writingStyle;

  const currentSession = sessions.find((s) => s.id === currentSessionId);

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isCustomModelInput, setIsCustomModelInput] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider(activeProvider || 'zai-coding-cn'));
  const [isSyncingModels, setIsSyncingModels] = useState(false);
  const [modelError, setModelError] = useState('');
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const historyTriggerRef = useRef<HTMLButtonElement>(null);
  const styleTriggerRef = useRef<HTMLButtonElement>(null);
  const modelMenuRef = useDialog(isModelMenuOpen, () => setIsModelMenuOpen(false), modelTriggerRef);
  const historyMenuRef = useDialog(isHistoryOpen, () => setIsHistoryOpen(false), historyTriggerRef);
  const modelMenuStyle = useAnchoredPopup(isModelMenuOpen, modelTriggerRef, modelMenuRef, { width: 275, align: 'start' });
  const historyMenuStyle = useAnchoredPopup(isHistoryOpen, historyTriggerRef, historyMenuRef, { width: 275, align: 'start' });

  // 监听当前作品变化，自动拉取历史会话记录
  useEffect(() => {
    if (currentProject?.id) {
      loadSessions(currentProject.id);
    }
  }, [currentProject?.id, loadSessions]);

  // 点击历史记录浮层外部自闭与 Esc 退出
  useEffect(() => {
    if (!isHistoryOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node) && !historyTriggerRef.current?.contains(e.target as Node)) {
        setIsHistoryOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isHistoryOpen, setIsHistoryOpen]);

  // 点击模型浮层外部自闭与 Esc 退出
  useEffect(() => {
    if (!isModelMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node) && !modelTriggerRef.current?.contains(e.target as Node)) {
        setIsModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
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
    const pov = bookPov(currentProject?.settings?.writingStyle?.pov, activeWritingStyle?.pov);
    if (pov === 'first_person') return '第一人称';
    if (pov === 'third_omniscient') return '全知';
    return '限知';
  }, [activeWritingStyle?.pov, currentProject?.settings]);

  useEffect(() => {
    let cancelled = false;
    setModelError('');
    setModels(getModelsForProvider(activeProvider));
    void window.api.byok.getModels(activeProvider).then((list) => {
      if (!cancelled && list.length > 0) setModels(list);
    }).catch((error: unknown) => {
      if (!cancelled) setModelError(String(error));
    });
    return () => { cancelled = true; };
  }, [activeProvider]);

  useEffect(() => {
    void setActiveProvider(useAgentStore.getState().activeProvider);
  }, [setActiveProvider]);

  const handleSyncModels = async () => {
    const provider = activeProvider;
    setIsSyncingModels(true);
    setModelError('');
    try {
      const res = await window.api.byok.fetchRemoteModels(provider);
      if (useAgentStore.getState().activeProvider !== provider) return;
      if (res.success && res.models) {
        setModels(res.models);
        showToast(`已更新 ${res.models.length} 个模型`, 'success');
      } else {
        setModelError(res.message || '服务商没有返回模型列表');
      }
    } catch (err) {
      if (useAgentStore.getState().activeProvider === provider) {
        setModelError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setIsSyncingModels(false);
    }
  };

  const activeModelMeta =
    models.find((m) => m.id === activeModelId) ||
    findModelMeta(activeProvider, activeModelId);

  const [newAxiomTitle, setNewAxiomTitle] = useState('');
  const [newAxiomContent, setNewAxiomContent] = useState('');
  const [newAxiomCategory, setNewAxiomCategory] = useState<AxiomCategory>('power');
  const [newAxiomScope, setNewAxiomScope] = useState<'project' | 'universe'>('project');
  const [isAddingAxiom, setIsAddingAxiom] = useState(false);
  const [editingAxiomId, setEditingAxiomId] = useState<string | null>(null);
  const [deletingAxiomId, setDeletingAxiomId] = useState<string | null>(null);
  const [selectedAxiomCategory, setSelectedAxiomCategory] = useState<string>('all');
  const [axiomSearchQuery, setAxiomSearchQuery] = useState<string>('');
  const [isAxiomPromptOpen, setIsAxiomPromptOpen] = useState(false);
  const [axiomPromptSeed, setAxiomPromptSeed] = useState('');
  const [axiomPromptCategory, setAxiomPromptCategory] = useState<AxiomCategory>('power');
  const [axiomPromptScope, setAxiomPromptScope] = useState<'project' | 'universe'>('project');
  const [isGeneratingAxiom, setIsGeneratingAxiom] = useState(false);

  // 角色检索与 AI 构想状态
  const [characterSearchQuery, setCharacterSearchQuery] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all');
  const [deletingCharacterId, setDeletingCharacterId] = useState<string | null>(null);
  const [isCharPromptOpen, setIsCharPromptOpen] = useState(false);
  const [charPromptSeed, setCharPromptSeed] = useState('');
  const [charPromptRole, setCharPromptRole] = useState<CharacterRole>('supporting');
  const [isGeneratingChar, setIsGeneratingChar] = useState(false);

  // 场景检索与 AI 构想状态
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [selectedLocationType, setSelectedLocationType] = useState<string>('all');
  const [deletingLocationId, setDeletingLocationId] = useState<string | null>(null);
  const [isLocPromptOpen, setIsLocPromptOpen] = useState(false);
  const [locPromptSeed, setLocPromptSeed] = useState('');
  const [locPromptType, setLocPromptType] = useState<LocationType>('landmark');
  const [isGeneratingLoc, setIsGeneratingLoc] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 流式输出或消息增加时自动吸底滚动
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleSendMessage = async () => {
    if (isGenerating || !inputText.trim()) return;
    if (!activeModelId) {
      setIsModelMenuOpen(true);
      return;
    }
    const submittedText = inputText;
    const completed = await generateCowrite(currentProject?.id || '', activeNode?.id || '', submittedText.trim());
    if (completed) setInputText((current) => current === submittedText ? '' : current);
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
    showToast('另起一条推演。这一章的正文不会变。', 'info');
    await generateCowrite(currentProject?.id || '', activeNode?.id || '', promptToUse);
  };

  const handleCreateOrUpdateAxiom = async () => {
    if (!newAxiomTitle.trim() || !newAxiomContent.trim()) return;
    if (editingAxiomId) {
      await updateAxiom(editingAxiomId, {
        title: newAxiomTitle.trim(),
        content: newAxiomContent.trim(),
        category: newAxiomCategory,
        scope: newAxiomScope,
      });
      showToast(`世界观法则【${newAxiomTitle.trim()}】已更新`, 'success');
      setEditingAxiomId(null);
    } else {
      await createAxiom(newAxiomTitle.trim(), newAxiomContent.trim(), newAxiomCategory, newAxiomScope);
      showToast(
        `世界观法则【${newAxiomTitle.trim()}】已建立（${newAxiomScope === 'universe' ? '宇宙共享' : '本作专属'}）`,
        'success'
      );
    }
    setNewAxiomTitle('');
    setNewAxiomContent('');
    setIsAddingAxiom(false);
  };

  const handleStartEditAxiom = (ax: {
    id: string;
    title: string;
    content: string;
    category: AxiomCategory;
    scope?: 'universe' | 'project';
  }) => {
    setEditingAxiomId(ax.id);
    setNewAxiomTitle(ax.title);
    setNewAxiomContent(ax.content);
    setNewAxiomCategory(ax.category);
    setNewAxiomScope(ax.scope || 'project');
    setIsAddingAxiom(true);
    setIsAxiomPromptOpen(false);
  };

  const handleDeleteAxiomWithConfirm = async (axiomId: string) => {
    try {
      await deleteAxiom(axiomId);
      setDeletingAxiomId(null);
      showToast('设定法则已成功删除', 'success');
    } catch (err) {
      console.error('Delete axiom failed:', err);
      showToast('删除设定法则失败', 'error');
    }
  };

  const handleAiGenerateAxiom = async () => {
    if (!currentProject) return;
    setIsGeneratingAxiom(true);
    try {
      showToast('AI 正在基于世界体系与逻辑因果构思法则设定...', 'info');
      const seedText = axiomPromptSeed.trim()
        ? `【设定构思】${axiomPromptSeed.trim()}`
        : '请基于当前作品世界观与体系，推演一条逻辑严密且具代价反噬的核心法则。';

      const result = await window.api.agent.generateAxiom({
        projectId: currentProject.id,
        prompt: seedText,
        category: axiomPromptCategory,
        scope: axiomPromptScope,
        provider: activeProvider,
        modelId: activeModelId,
      });

      const proposal = result.proposal;
      setIsAxiomPromptOpen(false);
      setAxiomPromptSeed('');
      // 填入新增/编辑卡片供创作者终审
      setEditingAxiomId(null);
      setNewAxiomTitle(proposal.title);
      setNewAxiomContent(proposal.content);
      setNewAxiomCategory(proposal.category);
      setNewAxiomScope(proposal.scope || 'project');
      setIsAddingAxiom(true);
      showToast(`已生成【${proposal.title}】法则草案，请核对定稿`, 'success');
    } catch (err) {
      console.error('Generate axiom failed:', err);
      showToast('AI 构想设定失败', 'error');
    } finally {
      setIsGeneratingAxiom(false);
    }
  };

  const handleAiPolishAxiom = async () => {
    if (!currentProject) return;
    setIsGeneratingAxiom(true);
    try {
      showToast('AI 正在扩写与完善设定机制与代价细节...', 'info');
      const seedPrompt = [
        newAxiomTitle.trim() ? `【设定名称】：${newAxiomTitle.trim()}` : '',
        newAxiomContent.trim() ? `【初步构思/草案】：${newAxiomContent.trim()}` : '',
        '请基于世界观深化此设定，细化其因果运行机制、明确不可违背的判定红线与触犯时的代价反噬。',
      ]
        .filter(Boolean)
        .join('\n');

      const result = await window.api.agent.generateAxiom({
        projectId: currentProject.id,
        prompt: seedPrompt,
        category: newAxiomCategory,
        scope: newAxiomScope,
        provider: activeProvider,
        modelId: activeModelId,
      });

      const proposal = result.proposal;
      if (!newAxiomTitle.trim() || newAxiomTitle.length < 4) {
        setNewAxiomTitle(proposal.title);
      }
      setNewAxiomContent(proposal.content);
      if (proposal.category) setNewAxiomCategory(proposal.category);
      showToast('AI 已完善设定机制与代价细节', 'success');
    } catch (err) {
      console.error('Polish axiom failed:', err);
      showToast('AI 完善设定失败', 'error');
    } finally {
      setIsGeneratingAxiom(false);
    }
  };

  const handleAiGenerateCharacter = async () => {
    if (!currentProject) return;
    setIsGeneratingChar(true);
    try {
      showToast('AI 正在基于世界法则与剧情构思人物人设...', 'info');
      const seedText = charPromptSeed.trim()
        ? `【人物定位】${charPromptRole}。\n【创作灵感】${charPromptSeed.trim()}`
        : `【人物定位】${charPromptRole}。请基于当前世界观设定与剧情发展自由构思。`;

      const result = await window.api.agent.generateCharacter({
        projectId: currentProject.id,
        prompt: seedText,
        provider: activeProvider,
        modelId: activeModelId,
      });

      const proposal = result.proposal;
      setIsCharPromptOpen(false);
      setCharPromptSeed('');
      openCreateCharacterModal(proposal);
      showToast(`已生成【${proposal.name}】人设草案，请在档案工坊中核对定稿`, 'success');
    } catch (err) {
      console.error('Generate character failed:', err);
      showToast('AI 构想人物失败', 'error');
    } finally {
      setIsGeneratingChar(false);
    }
  };

  const handleAiGenerateLocation = async () => {
    if (!currentProject) return;
    setIsGeneratingLoc(true);
    try {
      showToast('AI 正在构想场景空间与感官氛围细节...', 'info');
      const seedText = locPromptSeed.trim()
        ? `【场景类别】${locPromptType}。\n【创作构想】${locPromptSeed.trim()}`
        : `【场景类别】${locPromptType}。请基于当前世界观地理与剧情发展自由构思。`;

      const result = await window.api.agent.generateLocation({
        projectId: currentProject.id,
        prompt: seedText,
        provider: activeProvider,
        modelId: activeModelId,
      });

      const proposal = result.proposal;
      setIsLocPromptOpen(false);
      setLocPromptSeed('');
      openCreateLocationModal(proposal);
      showToast(`已生成【${proposal.name}】场景草案，请在工坊中核对定稿`, 'success');
    } catch (err) {
      console.error('Generate location failed:', err);
      showToast('AI 构想场景失败', 'error');
    } finally {
      setIsGeneratingLoc(false);
    }
  };

  const handleSetLocationToChapter = async (locName: string) => {
    if (!currentProject || !activeNode) return;
    try {
      await updateNode(activeNode.id, {
        projectId: currentProject.id,
        location: locName,
      });
      showToast(`已将当前章节【${activeNode.title}】的地点设为【${locName}】`, 'success');
    } catch {
      showToast('设置章节地点失败', 'error');
    }
  };

  const handleDeleteCharacterWithConfirm = async (charId: string) => {
    if (deletingCharacterId === charId) {
      await deleteCharacter(charId);
      setDeletingCharacterId(null);
    } else {
      setDeletingCharacterId(charId);
    }
  };

  const handleDeleteLocationWithConfirm = async (locId: string) => {
    if (deletingLocationId === locId) {
      await deleteLocation(locId);
      setDeletingLocationId(null);
    } else {
      setDeletingLocationId(locId);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('已复制到剪贴板', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleInsertProse = (text: string) => {
    insertTextToEditor(text);
    showToast('已插入这一章', 'success');
  };

  return (
    <aside aria-label="伴写面板" className="agent-panel inspector w-full h-full min-w-0 flex flex-col select-none text-[13px]">
      <div className="h-11 flex items-center px-2 gap-2 shrink-0 border-b border-[var(--separator)]">
        <div className="segmented flex-1 min-w-0" role="tablist" aria-label="伴写">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`segmented-item flex-1 min-w-0 text-[12px] ${isActive ? 'is-on' : ''}`}
              >
                <Icon className="agent-tab-icon w-3.5 h-3.5 shrink-0" />
                <span className="whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="w-px h-4 bg-[var(--separator)] shrink-0" aria-hidden="true" />
        <Tooltip content="收起伴写面板" shortcut="⌘+Shift+R" side="left">
          <button
            type="button"
            onClick={toggleRightSidebar}
            aria-label="收起伴写面板"
            className="toolbar-btn shrink-0"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>

      {/* Tab 1: AI 伴写对话 */}
      {activeTab === 'chat' && (
        <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden relative">
          {/* 顶部单行会话与历史管理条 (Refactoring UI 紧凑单行无遮挡设计) */}
          <div className="px-2.5 py-1.5 border-b border-[var(--separator)] flex items-center justify-between gap-1.5 relative select-none">
            {/* 左侧：当前会话与历史列表切换 */}
            <div className="flex flex-1 items-center gap-1.5 min-w-0">
              <button
                type="button"
                ref={historyTriggerRef}
                aria-haspopup="dialog"
                aria-expanded={isHistoryOpen}
                onClick={() => {
                  setIsHistoryOpen(!isHistoryOpen);
                  setIsModelMenuOpen(false);
                  setIsWritingStylePanelOpen(false);
                }}
                className="flex min-w-0 items-center gap-1 px-1.5 py-0.5 rounded text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition cursor-pointer"
                title="查看与切换历史对话存档"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span className="font-medium text-[11px] truncate">
                  {currentSession?.title || '新对话'}
                </span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 text-zinc-400 transition-transform ${
                    isHistoryOpen ? 'rotate-180 text-[#5671CB]' : ''
                  }`}
                />
              </button>

              {/* 历史对话下拉浮窗 */}
              {createPortal(
                <AnimatePresence>
                {isHistoryOpen && (
                  <motion.div
                    ref={historyMenuRef}
                    role="dialog"
                    aria-label="对话历史"
                    style={historyMenuStyle}
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="bg-white dark:bg-[#16171b] border border-zinc-200/90 dark:border-zinc-800 rounded-xl p-2.5 space-y-2 text-xs shadow-xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 pb-1 border-b border-zinc-100 dark:border-zinc-800">
                      <span className="flex items-center gap-1">
                        <MessageSquare className="w-3.5 h-3.5 text-[#5671CB]" />
                        <span>对话历史记录 ({sessions.length})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (currentProject) {
                            createSession(currentProject.id, activeNode?.id || null);
                            showToast('已开启新会话', 'info');
                          }
                        }}
                        className="text-[#5671CB] dark:text-[#9cb1f7] text-[10px] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <Plus className="w-2.5 h-2.5" />
                        <span>新建</span>
                      </button>
                    </div>

                    <div className="max-h-[220px] overflow-y-auto space-y-1">
                      {sessions.length === 0 ? (
                        <div className="text-center py-5 text-[11px] text-zinc-400">
                          暂无历史对话，点击「新建」开启
                        </div>
                      ) : (
                        sessions.map((s) => {
                          const isActive = s.id === currentSessionId;
                          return (
                            <div
                              key={s.id}
                              className={`flex items-center justify-between p-2 rounded-lg text-xs transition cursor-pointer group ${
                                isActive
                                  ? 'bg-[#5671CB]/10 text-[#5671CB] dark:text-[#9cb1f7] font-semibold border border-[#5671CB]/20'
                                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => selectSession(s.id)}
                                aria-current={isActive ? 'true' : undefined}
                                className="min-w-0 flex-1 rounded text-left pr-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5671CB]"
                              >
                                <span className="block truncate text-[11px] font-medium">
                                  {s.title || '灵感会话'}
                                </span>
                                <span className="block text-[9.5px] text-zinc-400 mt-0.5">
                                  {s.updatedAt?.slice(0, 16).replace('T', ' ')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (currentProject) {
                                    deleteSession(s.id, currentProject.id);
                                    showToast('已删除会话记录', 'info');
                                  }
                                }}
                                className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 text-zinc-400 hover:text-rose-500 rounded transition cursor-pointer"
                                title="删除此会话"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
                </AnimatePresence>,
                document.body,
              )}
            </div>

            {/* 右侧：模式状态指示 + 新增会话快捷按钮 */}
            <div className="flex max-w-[45%] min-w-0 items-center gap-1.5">
              {activeNode ? (
                <span
                  className="px-1.5 py-0.5 rounded bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 text-[10px] font-medium truncate"
                  title={`当前关联章节: ${activeNode.title}`}
                >
                  📖 {activeNode.title}
                </span>
              ) : (
                <span
                  className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[10px] font-medium whitespace-nowrap flex items-center gap-1"
                  title="未绑定特定章节，处于全书故事架构与大纲设计模式"
                >
                  <Compass className="w-2.5 h-2.5" />
                  <span>大纲构思</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => {
                  if (currentProject) {
                    createSession(currentProject.id, activeNode?.id || null);
                    showToast('已开启新创作会话', 'info');
                  }
                }}
                className="shrink-0 p-1 rounded text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition cursor-pointer"
                title="开启新对话会话"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 顶部单行胶囊工具栏：左模型，右文风 (Refactoring UI 紧凑单行无遮挡设计) */}
          <div className="px-2.5 py-1.5 bg-zinc-50/80 dark:bg-zinc-900/60 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center justify-between gap-1.5 relative select-none">
            {/* 左侧：伴写大模型胶囊 */}
            <div className="relative min-w-0 flex-1">
              <button
                type="button"
                ref={modelTriggerRef}
                aria-haspopup="dialog"
                aria-expanded={isModelMenuOpen}
                onClick={() => {
                  setIsHistoryOpen(false);
                  setIsModelMenuOpen(!isModelMenuOpen);
                  setIsWritingStylePanelOpen(false);
                }}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 hover:text-zinc-900 dark:hover:text-zinc-100 transition min-w-0 max-w-full cursor-pointer"
                title="点击切换伴写模型"
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="truncate">{activeModelMeta?.name || activeModelId || '选择模型'}</span>
                <ChevronDown
                  className={`w-3 h-3 text-zinc-400 shrink-0 transition-transform ${
                    isModelMenuOpen ? 'rotate-180 text-indigo-500' : ''
                  }`}
                />
              </button>

              {/* 模型快速切换悬浮卡片 (浮层设计，点击外部自闭，不挤压对话流) */}
              {createPortal(
                <AnimatePresence>
                {isModelMenuOpen && (
                  <motion.div
                    ref={modelMenuRef}
                    role="dialog"
                    aria-label="伴写模型"
                    style={modelMenuStyle}
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.15, ease: 'easeOut' }}
                    className="bg-white dark:bg-[#16171b] border border-zinc-200/90 dark:border-zinc-800 rounded-xl p-3 space-y-2.5 text-xs shadow-xl overflow-hidden"
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      <span className="flex items-center gap-1">
                        <Sliders className="w-3 h-3 text-indigo-500" />
                        <span>伴写模型</span>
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
                        aria-label="服务商"
                        value={activeProvider}
                        onChange={(e) => {
                          const newP = e.target.value;
                          void setActiveProvider(newP);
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
                        <option value="groq">Groq</option>
                        <option value="ollama">Ollama (本地模型)</option>
                        <option value="custom">自定义兼容端点</option>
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
                        aria-label="模型"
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
                        <option value="" disabled>选择模型</option>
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
                        <option value="__custom__">输入模型名称…</option>
                      </select>
                    </div>

                    {modelError && (
                      <div role="alert" className="space-y-2 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                        <p>未能获取{activeProvider === 'ollama' ? ' Ollama ' : ''}模型列表。{activeProvider === 'ollama' ? '请确认 Ollama 已启动，再重试。' : '可以重试，或检查这个服务商的配置。'}</p>
                        <div className="flex gap-3">
                          <button type="button" disabled={isSyncingModels} onClick={handleSyncModels} className="text-[#5671CB] disabled:opacity-50">重试</button>
                          <button type="button" onClick={() => { setIsModelMenuOpen(false); setIsSettingsOpen(true, activeProvider); }} className="text-[#5671CB]">检查配置</button>
                        </div>
                        <details>
                          <summary className="cursor-pointer text-zinc-500">错误详情</summary>
                          <p className="mt-1 break-words select-text">{modelError}</p>
                        </details>
                      </div>
                    )}

                    {isCustomModelInput && (
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={customModelInput}
                          onChange={(e) => setCustomModelInput(e.target.value)}
                          placeholder="输入自定义模型 ID"
                          className="min-w-0 flex-1 px-2 py-1 text-xs border border-indigo-300 dark:border-indigo-700 rounded-lg bg-white dark:bg-zinc-900 font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500 text-zinc-800 dark:text-zinc-200"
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
                          className="btn-primary px-3 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                        >
                          确认
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
                </AnimatePresence>,
                document.body,
              )}
            </div>

            {/* 右侧：宇宙文风与叙事视角胶囊 */}
            <div className="relative min-w-0 flex-1">
              <button
                type="button"
                ref={styleTriggerRef}
                aria-haspopup="dialog"
                aria-expanded={isWritingStylePanelOpen}
                onClick={() => {
                  setIsHistoryOpen(false);
                  setIsWritingStylePanelOpen(!isWritingStylePanelOpen);
                  setIsModelMenuOpen(false);
                }}
                className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 hover:text-[#5671CB] dark:hover:text-[#9cb1f7] transition min-w-0 max-w-full cursor-pointer"
                title="调整这个系列的文风和人称"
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
                anchorRef={styleTriggerRef}
                onClose={() => setIsWritingStylePanelOpen(false)}
              />
            </div>
          </div>

          <div aria-label="伴写消息" className="flex-1 min-h-0 min-w-0 overflow-y-auto p-3 space-y-5">
            {/* 未打开作品时的灵感导引卡片 */}
            {!currentProject && (
              <div className="p-3.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-xl space-y-2 mb-2 shadow-2xs">
                <div className="flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100 font-bold text-xs">
                  <Sparkles className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-300" />
                  <span>还没有打开作品</span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  打开已有作品，或开始一部新作品。
                </p>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    onClick={() => useProjectStore.getState().setIsNewProjectModalOpen(true)}
                    className="px-3 py-1 rounded-md text-[10px] font-medium flex items-center gap-1 cursor-pointer text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>开始新作品</span>
                  </button>
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`min-w-0 flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`min-w-0 select-text leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] text-xs ${
                    m.role === 'user'
                      ? 'max-w-[95%] rounded-xl bg-[var(--fill-tertiary)] px-3 py-2 text-zinc-700 dark:text-zinc-200'
                      : 'w-full text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {m.content ? (
                    m.content
                  ) : isGenerating && m === messages[messages.length - 1] ? (
                    <div className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400 py-0.5">
                      <Sparkles className="w-3.5 h-3.5 animate-spin text-[#5671CB] dark:text-[#9cb1f7]" />
                      <span>正在写…</span>
                    </div>
                  ) : (
                    !turnError(m) && <span className="text-zinc-500">{draftPaused(m.metadata, m.content) ? '已暂停，尚未生成正文' : '本轮没有正文'}</span>
                  )}
                </div>
                {turnError(m) && (
                  <div className="w-full mt-1 space-y-2 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-300" role="status">
                    <p>{m.content ? '这次生成未完成，已有草稿已保留。' : '这次未能生成草稿。'}可以检查模型后重试。</p>
                    <button type="button" onClick={() => setIsModelMenuOpen(true)} className="text-[#5671CB]">检查模型</button>
                    <details>
                      <summary className="cursor-pointer text-zinc-500">错误详情</summary>
                      <p className="mt-1 break-words select-text">{turnError(m)}</p>
                    </details>
                  </div>
                )}
                {m.role === 'assistant' && Array.isArray((m.metadata as { omissions?: string[] } | undefined)?.omissions) &&
                  ((m.metadata as { omissions?: string[] }).omissions || []).length > 0 && (
                    <p className="max-w-[95%] mt-1 text-[11px] text-zinc-500">
                      {((m.metadata as { omissions: string[] }).omissions).join('。')}
                    </p>
                  )}
                {m.role === 'assistant' && Boolean((m.metadata as { retriedAfterContextExceeded?: boolean } | undefined)?.retriedAfterContextExceeded) && (
                  <p className="max-w-[95%] mt-1 text-[11px] text-zinc-500">这轮上下文过长，已自动压缩后重试</p>
                )}
                {m.role === 'assistant' && isGenerating && (m.metadata as { toolLabel?: string } | undefined)?.toolLabel && (
                  <p className="max-w-[95%] mt-1 text-[11px] text-zinc-500">{(m.metadata as { toolLabel: string }).toolLabel}</p>
                )}

                {/* 角色提议卡 (Character Proposals) */}
                {m.role === 'assistant' && m.metadata?.proposals && Array.isArray(m.metadata.proposals) && (
                  <div className="w-full min-w-0 space-y-3 mt-3">
                    {m.metadata.proposals.map((prop, pIdx) => (
                      <CharacterProposalCard
                        key={`char_prop_${m.id}_${pIdx}_${prop.name}`}
                        proposal={prop}
                      />
                    ))}
                  </div>
                )}

                {/* 场景地点提议卡 (Location Proposals) */}
                {m.role === 'assistant' && m.metadata?.locationProposals && Array.isArray(m.metadata.locationProposals) && (
                  <div className="w-full min-w-0 space-y-3 mt-3">
                    {m.metadata.locationProposals.map((prop, pIdx) => (
                      <LocationProposalCard
                        key={`loc_prop_${m.id}_${pIdx}_${prop.name}`}
                        proposal={prop}
                      />
                    ))}
                  </div>
                )}
                {m.role === 'assistant' && Array.isArray((m.metadata as { foreshadowingProposals?: unknown[] } | undefined)?.foreshadowingProposals) &&
                  ((m.metadata as { foreshadowingProposals: Array<{ nodeId: string; action: 'plant' | 'payoff'; description: string; linkedForeshadowId?: string }> }).foreshadowingProposals).map((prop) => (
                    <ForeshadowConfirm key={`fs_${m.id}_${prop.nodeId}_${prop.description}`} proposal={prop} />
                  ))}
                {m.role === 'assistant' && Array.isArray((m.metadata as { outlineDeletions?: unknown[] } | undefined)?.outlineDeletions) &&
                  ((m.metadata as { outlineDeletions: Array<{ nodeId: string; title: string }> }).outlineDeletions).map((prop) => (
                    <OutlineDeletionConfirm key={`del_${m.id}_${prop.nodeId}`} proposal={prop} />
                  ))}

                {m.role === 'assistant' && <OutlineDraftList text={m.content} />}

                {m.role === 'assistant' && m.id !== 'init' && !isGenerating && draftPaused(m.metadata, m.content) && (
                  <div className="mt-2 flex w-full items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-zinc-500">
                      <Pause className="h-3 w-3 shrink-0" />已暂停
                    </span>
                    <button
                      type="button"
                      onClick={() => resumeCowrite(m.id)}
                      className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      title="接着写刚才停下的草稿，已有内容保留"
                    >
                      <Play className="h-3 w-3 shrink-0" />继续写草稿
                    </button>
                  </div>
                )}
                {m.role === 'assistant' && m.id !== 'init' && !m.id.startsWith('welcome_') && Boolean(m.content?.trim()) && !isGenerating && (
                  <div className="mt-1.5 flex w-full flex-wrap items-center justify-end gap-2 text-[11px] text-zinc-500">
                    {(() => {
                      const prose = insertableDraft(m.content);
                      if (prose && currentProject && activeNode) {
                        return (
                          <button
                            type="button"
                            onClick={() => handleInsertProse(prose)}
                            className="btn-secondary inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 font-medium"
                            title="插入到当前光标所在正文位置"
                          >
                            <ArrowDownToLine className="h-3 w-3 shrink-0" />插入正文
                          </button>
                        );
                      }
                      const failure = draftFailureNote(m.content);
                      return failure ? <span className="min-w-0 flex-1">{failure}</span> : null;
                    })()}
                    <AgentActionMenu
                      label="草稿更多操作"
                      items={[
                        { label: copiedId === m.id ? '已复制' : '复制草稿', icon: copiedId === m.id ? Check : Copy, onSelect: () => handleCopy(m.id, m.content) },
                        { label: '换一种写法', icon: RotateCw, onSelect: () => handleRegenerate(messages.indexOf(m)) },
                      ]}
                    />
                  </div>
                )}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="shrink-0 border-t border-[var(--separator)] p-2.5">
            <div className="rounded-xl bg-[var(--content)] p-2 shadow-sm ring-1 ring-inset ring-[var(--separator)] focus-within:ring-[#5671CB]">
              <textarea
                ref={inputRef}
                rows={2}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                disabled={isGenerating}
                aria-label="告诉助手这一段要写什么"
                placeholder={isGenerating ? '正在写，可以随时停止…' : activeNode ? '说说这一段要发生什么…' : '说说要写的故事…'}
                className="block w-full min-w-0 resize-none bg-transparent px-1 py-1 text-xs leading-relaxed outline-none focus-visible:outline-none placeholder:text-zinc-400"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <AgentActionMenu
                  label="写作灵感"
                  items={(activeNode ? PROSE_INSPIRATION_CHIPS : OUTLINE_INSPIRATION_CHIPS).map((chip) => ({
                    label: chip.label,
                    icon: chip.icon,
                    onSelect: () => {
                      setInputText(chip.prompt);
                      requestAnimationFrame(() => inputRef.current?.focus());
                    },
                    disabled: isGenerating,
                  }))}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />写作灵感<ChevronDown className="h-3 w-3 shrink-0" />
                </AgentActionMenu>
                {isGenerating ? (
                  <button
                    type="button"
                    onClick={abortCowrite}
                    className="btn-secondary inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs"
                  >
                    <Square className="h-3 w-3 shrink-0 fill-current" />停止
                  </button>
                ) : !activeModelId ? (
                  <button type="button" onClick={() => setIsModelMenuOpen(true)} className="btn-secondary h-7 shrink-0 rounded-md px-2.5 text-xs">
                    选择模型
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendMessage}
                    disabled={!inputText.trim()}
                    title="Enter 发送 · Shift+Enter 换行"
                    className="btn-primary inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 text-xs font-medium disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5 shrink-0" />发送
                  </button>
                )}
              </div>
            </div>
            <details className="group mt-2 text-[10px] leading-relaxed text-zinc-500">
              <summary className="flex cursor-pointer list-none items-start gap-1 [&::-webkit-details-marker]:hidden">
                <ChevronDown className="mt-0.5 h-3 w-3 shrink-0 transition-transform group-open:rotate-180" />
                <span>使用云端模型会发送正文与设定</span>
              </summary>
              <p className="pt-1 pl-4">{MANUSCRIPT_LEAVES_NOTICE}</p>
            </details>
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
              {/* 头部操作栏 */}
              <div className="flex justify-between items-center min-w-0">
                <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <span>核心世界设定</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-mono">
                    {(currentProject?.axioms || []).length}
                  </span>
                </span>
                <button
                  onClick={() => {
                    if (isAddingAxiom) {
                      setIsAddingAxiom(false);
                      setEditingAxiomId(null);
                    } else {
                      setEditingAxiomId(null);
                      setNewAxiomTitle('');
                      setNewAxiomContent('');
                      setIsAddingAxiom(true);
                      setIsAxiomPromptOpen(false);
                    }
                  }}
                  className="text-zinc-800 dark:text-zinc-200 font-semibold hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>{isAddingAxiom && !editingAxiomId ? '收起录入' : '新增设定'}</span>
                </button>
              </div>

              {/* 快捷工具栏 (AI 构想 / 起名工坊 / 设定排查) */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
                <button
                  onClick={() => {
                    setIsAxiomPromptOpen(!isAxiomPromptOpen);
                    if (!isAxiomPromptOpen) {
                      setIsAddingAxiom(false);
                      setEditingAxiomId(null);
                    }
                  }}
                  className={`text-xs font-medium flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md transition shrink-0 whitespace-nowrap ${
                    isAxiomPromptOpen
                      ? 'bg-[#5671CB] text-white shadow-2xs'
                      : 'text-[#5671CB] dark:text-[#9cb1f7] bg-[#5671CB]/10 hover:bg-[#5671CB]/20'
                  }`}
                  title="智能推演并构思世界观设定与法则"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>AI 构想</span>
                </button>
                <button
                  onClick={() => useNamingStore.getState().openNamingForge('technique')}
                  className="text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition shrink-0 whitespace-nowrap"
                  title="打开宇宙万物灵感起名工坊 (功法/法宝/势力)"
                >
                  <Sparkles className="w-3 h-3 text-[#5671CB] shrink-0" />
                  <span>起名工坊</span>
                </button>
                <button
                  onClick={() => setActiveTab('audit')}
                  className="text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition shrink-0 whitespace-nowrap"
                  title="切换至设定与人设审查报告"
                >
                  <ShieldAlert className="w-3 h-3 text-[#5671CB] shrink-0" />
                  <span>核对</span>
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
                    className="w-full pl-8 pr-2.5 py-1 text-xs bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-md outline-none focus:ring-1 focus:ring-[#5671CB]"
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

              {/* AI 世界设定智能构想展开面板 */}
              <AnimatePresence>
                {isAxiomPromptOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 space-y-2 overflow-hidden shadow-2xs"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#5671CB] shrink-0" />
                        <span>AI 智能构想世界设定</span>
                      </span>
                      <button
                        onClick={() => setIsAxiomPromptOpen(false)}
                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-[10px] cursor-pointer"
                      >
                        收起
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="输入设定构思灵感（如：修真渡劫雷罚机制），或留空自由推演..."
                      value={axiomPromptSeed}
                      onChange={(e) => setAxiomPromptSeed(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs outline-none focus:ring-1 focus:ring-[#5671CB]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={axiomPromptCategory}
                        onChange={(e) => setAxiomPromptCategory(e.target.value as AxiomCategory)}
                        className="w-full px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="power">力量体系</option>
                        <option value="physics">物理法则</option>
                        <option value="geography">地理空间</option>
                        <option value="society">社会阶层</option>
                        <option value="constraint">行为红线</option>
                      </select>
                      <select
                        value={axiomPromptScope}
                        onChange={(e) => setAxiomPromptScope(e.target.value === 'universe' ? 'universe' : 'project')}
                        className="w-full px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="project">📖 本书专属</option>
                        <option value="universe">🌌 宇宙共享</option>
                      </select>
                    </div>
                    <div className="flex justify-end items-center gap-1.5 pt-1 border-t border-zinc-200/60 dark:border-zinc-700/60">
                      <button
                        onClick={() => setIsAxiomPromptOpen(false)}
                        className="px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 rounded-md cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        取消
                      </button>
                      <button
                        disabled={isGeneratingAxiom}
                        onClick={handleAiGenerateAxiom}
                        className="btn-primary px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                      >
                        {isGeneratingAxiom ? (
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        ) : (
                          <Sparkles className="w-3 h-3 shrink-0" />
                        )}
                        <span>{isGeneratingAxiom ? '构思中...' : '生成设定草案'}</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 手动新增与草案编辑卡片 */}
              <AnimatePresence>
                {isAddingAxiom && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 space-y-2 overflow-hidden shadow-2xs"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <span className="flex items-center gap-1.5">
                        <ScrollText className="w-3.5 h-3.5 text-[#5671CB] shrink-0" />
                        <span>{editingAxiomId ? '编辑世界设定' : '新增世界设定'}</span>
                      </span>
                      <button
                        onClick={() => {
                          setIsAddingAxiom(false);
                          setEditingAxiomId(null);
                        }}
                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-[10px] cursor-pointer"
                      >
                        收起
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="设定名称 (如: 魔法能量守恒)"
                      value={newAxiomTitle}
                      onChange={(e) => setNewAxiomTitle(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs outline-none focus:ring-1 focus:ring-[#5671CB]"
                    />
                    <textarea
                      rows={3}
                      placeholder="具体不可违背的法则、设定细节、边界限制与触碰反噬代价..."
                      value={newAxiomContent}
                      onChange={(e) => setNewAxiomContent(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs resize-none outline-none focus:ring-1 focus:ring-[#5671CB]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newAxiomCategory}
                        onChange={(e) => setNewAxiomCategory(e.target.value as AxiomCategory)}
                        className="w-full px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 font-medium text-zinc-800 dark:text-zinc-200"
                      >
                        <option value="power">力量体系</option>
                        <option value="physics">物理法则</option>
                        <option value="geography">地理空间</option>
                        <option value="society">社会阶层</option>
                        <option value="constraint">行为红线</option>
                      </select>
                      <select
                        value={newAxiomScope}
                        onChange={(e) => setNewAxiomScope(e.target.value === 'universe' ? 'universe' : 'project')}
                        className="w-full px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 font-medium"
                      >
                        <option value="project">📖 本书专属</option>
                        <option value="universe">🌌 宇宙共享</option>
                      </select>
                    </div>
                    <div className="flex justify-between items-center pt-1.5 border-t border-zinc-200/60 dark:border-zinc-700/60 gap-2">
                      <button
                        type="button"
                        onClick={handleAiPolishAxiom}
                        disabled={isGeneratingAxiom}
                        className="text-[#5671CB] dark:text-[#9cb1f7] hover:bg-[#5671CB]/10 px-2 py-1 rounded text-xs flex items-center gap-1 font-medium cursor-pointer transition shrink-0 whitespace-nowrap disabled:opacity-50"
                        title="基于已有名称或草案，由 AI 智能扩写充实法则机制与红线代价"
                      >
                        {isGeneratingAxiom ? (
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        ) : (
                          <Sparkles className="w-3 h-3 shrink-0" />
                        )}
                        <span>{isGeneratingAxiom ? '完善中...' : 'AI 辅助扩写'}</span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => {
                            setIsAddingAxiom(false);
                            setEditingAxiomId(null);
                          }}
                          className="px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 rounded-md cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          取消
                        </button>
                        <button
                          onClick={handleCreateOrUpdateAxiom}
                          className="btn-primary px-3 py-1 rounded-md text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          {editingAxiomId ? '保存修改' : '保存'}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 设定卡片列表 */}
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
                        className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/60 space-y-1.5 hover:shadow-xs transition"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-bold text-zinc-800 dark:text-zinc-200 truncate">
                              {idx + 1}. {ax.title}
                            </span>
                            {ax.scope === 'universe' ? (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 font-semibold border border-purple-200 dark:border-purple-800 shrink-0">
                                🌌 宇宙共享
                              </span>
                            ) : (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-700 text-zinc-500 font-medium shrink-0">
                                📖 本作专属
                              </span>
                            )}
                          </div>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${catInfo.color}`}>
                            {catInfo.label}
                          </span>
                        </div>
                        <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed text-[11px]">
                          {ax.content}
                        </p>
                        <div className="flex justify-between items-center pt-1 border-t border-zinc-100 dark:border-zinc-700/40 text-[10px]">
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => handleStartEditAxiom(ax)}
                              className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              <Edit3 className="w-2.5 h-2.5 shrink-0" />
                              <span>编辑</span>
                            </button>
                            <button
                              onClick={() => toggleAxiomScope(ax.id)}
                              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer shrink-0 whitespace-nowrap"
                              title={ax.scope === 'universe' ? '只在这本书里使用' : '这个系列里的书都能用'}
                            >
                              {ax.scope === 'universe' ? '转专属' : '升共享'}
                            </button>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() =>
                                insertTextToEditor(`\n【设定法则：${ax.title}】${ax.content}\n`)
                              }
                              className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                              title="在当前光标处引用该设定"
                            >
                              <ArrowDownToLine className="w-3 h-3 shrink-0" />
                              <span>引用</span>
                            </button>
                            {deletingAxiomId === ax.id ? (
                              <span className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                                <span className="text-rose-500 font-medium">确认删除?</span>
                                <button
                                  onClick={() => handleDeleteAxiomWithConfirm(ax.id)}
                                  className="text-rose-600 font-bold hover:underline cursor-pointer"
                                >
                                  是
                                </button>
                                <button
                                  onClick={() => setDeletingAxiomId(null)}
                                  className="text-zinc-400 hover:underline cursor-pointer"
                                >
                                  否
                                </button>
                              </span>
                            ) : (
                              <button
                                onClick={() => setDeletingAxiomId(ax.id)}
                                className="text-zinc-400 hover:text-rose-500 p-0.5 transition cursor-pointer shrink-0"
                                title="删除该设定法则"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
              ) : (
                <div className="text-center text-zinc-400 p-6 text-xs">暂无世界观法则设定</div>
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
              {/* 头部操作栏 */}
              <div className="flex justify-between items-center min-w-0">
                <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <span>登场人物档案</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-mono">
                    {characters.length}
                  </span>
                </span>
                <button
                  onClick={() => openCreateCharacterModal()}
                  className="text-zinc-800 dark:text-zinc-200 font-semibold hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>新增人物</span>
                </button>
              </div>

              {/* 快捷工具栏 (AI 构想 / 正文提取 / 起名工坊) */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
                <button
                  onClick={() => setIsCharPromptOpen(!isCharPromptOpen)}
                  className={`text-xs font-medium flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md transition shrink-0 whitespace-nowrap ${
                    isCharPromptOpen
                      ? 'bg-[#5671CB] text-white shadow-2xs'
                      : 'text-[#5671CB] dark:text-[#9cb1f7] bg-[#5671CB]/10 hover:bg-[#5671CB]/20'
                  }`}
                  title="由 AI 智能构思人设"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>AI 构想</span>
                </button>
                <button
                  onClick={() => setIsEntityExtractorOpen(true)}
                  className="text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition shrink-0 whitespace-nowrap"
                  title="从当前章节正文中扫描并批量提取人物与场景"
                >
                  <Search className="w-3 h-3 text-[#5671CB] shrink-0" />
                  <span>正文提取</span>
                </button>
                <button
                  onClick={() => useNamingStore.getState().openNamingForge('character')}
                  className="text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition shrink-0 whitespace-nowrap"
                  title="打开宇宙万物灵感起名工坊"
                >
                  <Sparkles className="w-3 h-3 text-[#5671CB] shrink-0" />
                  <span>起名工坊</span>
                </button>
              </div>

              {/* 角色搜索与角色定位筛选 */}
              <div className="space-y-1.5 pb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="搜索人物姓名、特征或性格..."
                    value={characterSearchQuery}
                    onChange={(e) => setCharacterSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1 text-xs bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-md outline-none focus:ring-1 focus:ring-[#5671CB]"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[10px]">
                  {[
                    { id: 'all', label: '全部' },
                    { id: 'protagonist', label: '主角' },
                    { id: 'antagonist', label: '反派' },
                    { id: 'supporting', label: '配角' },
                    { id: 'minor', label: '龙套' },
                  ].map((roleItem) => (
                    <button
                      key={roleItem.id}
                      onClick={() => setSelectedRoleFilter(roleItem.id)}
                      className={`px-2 py-0.5 rounded-md transition shrink-0 cursor-pointer ${
                        selectedRoleFilter === roleItem.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {roleItem.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* AI 智能构想展开面板 */}
              <AnimatePresence>
                {isCharPromptOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 space-y-2 overflow-hidden shadow-2xs"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#5671CB]" />
                        <span>AI 智能构想新人物</span>
                      </span>
                      <button
                        onClick={() => setIsCharPromptOpen(false)}
                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-[10px] cursor-pointer"
                      >
                        收起
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="输入人设灵感或留空由 AI 基于当前世界观与剧情自由发散..."
                      value={charPromptSeed}
                      onChange={(e) => setCharPromptSeed(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs outline-none focus:ring-1 focus:ring-[#5671CB]"
                    />
                    <div className="flex justify-between items-center gap-2 pt-1 border-t border-zinc-200/60 dark:border-zinc-700/60">
                      <select
                        value={charPromptRole}
                        onChange={(e) => setCharPromptRole(e.target.value as CharacterRole)}
                        className="px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 font-medium shrink-0"
                      >
                        <option value="protagonist">主角</option>
                        <option value="antagonist">反派</option>
                        <option value="supporting">配角</option>
                        <option value="minor">龙套</option>
                      </select>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => setIsCharPromptOpen(false)}
                          className="px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 rounded-md cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          取消
                        </button>
                        <button
                          disabled={isGeneratingChar}
                          onClick={handleAiGenerateCharacter}
                          className="btn-primary px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                        >
                          {isGeneratingChar ? (
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          ) : (
                            <Sparkles className="w-3 h-3 shrink-0" />
                          )}
                          <span>{isGeneratingChar ? '构思中...' : '生成并微调'}</span>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 角色卡片列表 */}
              {characters
                .filter((char) => {
                  const matchRole =
                    selectedRoleFilter === 'all' || char.role === selectedRoleFilter;
                  const matchSearch =
                    !characterSearchQuery ||
                    char.name.toLowerCase().includes(characterSearchQuery.toLowerCase()) ||
                    (char.summary && char.summary.toLowerCase().includes(characterSearchQuery.toLowerCase())) ||
                    (Array.isArray(char.personality) && char.personality.some((p) => p.toLowerCase().includes(characterSearchQuery.toLowerCase())));
                  return matchRole && matchSearch;
                })
                .map((char) => {
                  const roleInfo = ROLE_MAP[char.role] || ROLE_MAP.supporting;
                  return (
                    <div
                      key={char.id}
                      className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/60 space-y-2 hover:shadow-xs transition"
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <User className="w-4 h-4 text-zinc-700 dark:text-zinc-300 shrink-0" />
                          <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                            {char.name}
                          </span>
                          {char.aliases && char.aliases.length > 0 && (
                            <span className="text-[10px] text-zinc-400 truncate max-w-[80px]">
                              ({char.aliases[0]})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {char.scope === 'universe' ? (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 font-semibold border border-purple-200 dark:border-purple-800 shrink-0">
                              🌌 宇宙共享
                            </span>
                          ) : (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-medium shrink-0">
                              📖 本作专属
                            </span>
                          )}
                          <span className={`text-[10px] px-2 py-0.2 rounded-full font-semibold border ${roleInfo.color}`}>
                            {roleInfo.label}
                          </span>
                        </div>
                      </div>

                      <p className="text-zinc-600 dark:text-zinc-400 text-[11px] leading-relaxed">
                        {char.summary || '暂无人物背景简介'}
                      </p>

                      {/* 性格特质标签 */}
                      {char.personality && char.personality.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {char.personality.map((trait, tIdx) => (
                            <span
                              key={tIdx}
                              className="text-[9.5px] px-1.5 py-0.2 rounded bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700"
                            >
                              {trait}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* 生图锚点 Prompt */}
                      {char.visualAnchorPrompt && (
                        <div className="p-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                          <div className="flex justify-between items-center">
                            <div className="text-[9.5px] text-zinc-400 font-semibold flex items-center gap-1 font-mono uppercase">
                              <Sparkles className="w-3 h-3 text-[#5671CB]" />
                              <span>外观描述</span>
                            </div>
                            <button
                              onClick={() => handleCopy(char.id, char.visualAnchorPrompt!)}
                              className="text-[9.5px] text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 font-medium flex items-center gap-0.5 cursor-pointer"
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
                          <div className="font-mono text-[9.5px] text-zinc-700 dark:text-zinc-300 break-words bg-zinc-50 dark:bg-zinc-800/80 p-1.5 rounded border border-zinc-200/70 dark:border-zinc-700/60 leading-relaxed max-h-12 overflow-y-auto">
                            {char.visualAnchorPrompt}
                          </div>
                        </div>
                      )}

                      {/* 底部就近操作栏 (Proximity Actions) */}
                      <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-700/40 text-[10px]">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openEditCharacterModal(char)}
                            className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                            <span>编辑档案</span>
                          </button>
                          <button
                            onClick={() => toggleCharacterScope(char.id)}
                            title={char.scope === 'universe' ? '只在这本书里使用' : '这个系列里的书都能用'}
                            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                          >
                            {char.scope === 'universe' ? '转专属' : '升共享'}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => insertTextToEditor(` @${char.name} `)}
                            title="在当前光标处提及该角色"
                            className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 font-medium flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            <span>提及</span>
                          </button>
                          {deletingCharacterId === char.id ? (
                            <span className="flex items-center gap-1">
                              <span className="text-rose-500 font-medium">确认删除?</span>
                              <button
                                onClick={() => handleDeleteCharacterWithConfirm(char.id)}
                                className="text-rose-600 font-bold hover:underline cursor-pointer"
                              >
                                是
                              </button>
                              <button
                                onClick={() => setDeletingCharacterId(null)}
                                className="text-zinc-400 hover:underline cursor-pointer"
                              >
                                否
                              </button>
                            </span>
                          ) : (
                            <button
                              onClick={() => handleDeleteCharacterWithConfirm(char.id)}
                              className="text-zinc-400 hover:text-rose-500 transition cursor-pointer"
                              title="删除此角色"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

              {characters.length === 0 && (
                <div className="text-center text-zinc-400 p-6 text-xs">
                  暂无登场角色，可点击「新增」或「AI 构想」快速生成
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab: 地理空间与场景库 */}
      {activeTab === 'locations' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {!currentProject ? (
            <div className="p-8 text-center text-zinc-400 space-y-3">
              <MapPin className="w-10 h-10 text-zinc-400 mx-auto opacity-70" />
              <p className="font-semibold text-zinc-700 dark:text-zinc-300 text-xs">未打开具体作品</p>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                记录故事中出现的地理地标、险境位面与室内场景。进入作品后即可管理。
              </p>
            </div>
          ) : (
            <>
              {/* 头部操作栏 */}
              <div className="flex justify-between items-center min-w-0">
                <span className="text-zinc-500 dark:text-zinc-400 text-[11px] font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                  <span>场景与地理空间</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-mono">
                    {locations.length}
                  </span>
                </span>
                <button
                  onClick={() => openCreateLocationModal()}
                  className="text-zinc-800 dark:text-zinc-200 font-semibold hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>新增场景</span>
                </button>
              </div>

              {/* 快捷工具栏 (AI 构想 / 正文提取 / 起名工坊) */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5">
                <button
                  onClick={() => setIsLocPromptOpen(!isLocPromptOpen)}
                  className={`text-xs font-medium flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md transition shrink-0 whitespace-nowrap ${
                    isLocPromptOpen
                      ? 'bg-[#5671CB] text-white shadow-2xs'
                      : 'text-[#5671CB] dark:text-[#9cb1f7] bg-[#5671CB]/10 hover:bg-[#5671CB]/20'
                  }`}
                  title="由 AI 智能构思场景地点"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>AI 构想</span>
                </button>
                <button
                  onClick={() => setIsEntityExtractorOpen(true)}
                  className="text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition shrink-0 whitespace-nowrap"
                  title="从当前章节正文中扫描并批量提取场景与人物"
                >
                  <Search className="w-3 h-3 text-[#5671CB] shrink-0" />
                  <span>正文提取</span>
                </button>
                <button
                  onClick={() => useNamingStore.getState().openNamingForge('location')}
                  className="text-zinc-600 dark:text-zinc-300 hover:text-[#5671CB] text-xs flex items-center gap-1 cursor-pointer px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 transition shrink-0 whitespace-nowrap"
                  title="打开宇宙万物灵感起名工坊"
                >
                  <Sparkles className="w-3 h-3 text-[#5671CB] shrink-0" />
                  <span>起名工坊</span>
                </button>
              </div>

              {/* 场景搜索与类型筛选 */}
              <div className="space-y-1.5 pb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="搜索场景名称、地貌特征或禁忌规则..."
                    value={locationSearchQuery}
                    onChange={(e) => setLocationSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-1 text-xs bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 rounded-md outline-none focus:ring-1 focus:ring-[#5671CB]"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[10px]">
                  {[
                    { id: 'all', label: '全部' },
                    { id: 'landmark', label: '地标据点' },
                    { id: 'interior', label: '室内空间' },
                    { id: 'exterior', label: '旷野险境' },
                    { id: 'realm', label: '秘境位面' },
                  ].map((typeItem) => (
                    <button
                      key={typeItem.id}
                      onClick={() => setSelectedLocationType(typeItem.id)}
                      className={`px-2 py-0.5 rounded-md transition shrink-0 cursor-pointer ${
                        selectedLocationType === typeItem.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      {typeItem.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* AI 场景构想展开面板 */}
              <AnimatePresence>
                {isLocPromptOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200/90 dark:border-zinc-700/80 space-y-2 overflow-hidden shadow-2xs"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#5671CB]" />
                        <span>AI 智能构想新场景</span>
                      </span>
                      <button
                        onClick={() => setIsLocPromptOpen(false)}
                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 text-[10px] cursor-pointer"
                      >
                        收起
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="输入场景灵感或留空由 AI 基于世界观与大纲自由发散 (如: 迷雾古刹、赛博黑市)..."
                      value={locPromptSeed}
                      onChange={(e) => setLocPromptSeed(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-xs outline-none focus:ring-1 focus:ring-[#5671CB]"
                    />
                    <div className="flex justify-between items-center gap-2 pt-1 border-t border-zinc-200/60 dark:border-zinc-700/60">
                      <select
                        value={locPromptType}
                        onChange={(e) => setLocPromptType(e.target.value as LocationType)}
                        className="px-2 py-1 text-xs border border-zinc-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-900 font-medium shrink-0"
                      >
                        <option value="landmark">地标据点</option>
                        <option value="interior">室内空间</option>
                        <option value="exterior">旷野险境</option>
                        <option value="realm">秘境位面</option>
                      </select>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          onClick={() => setIsLocPromptOpen(false)}
                          className="px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 rounded-md cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          取消
                        </button>
                        <button
                          disabled={isGeneratingLoc}
                          onClick={handleAiGenerateLocation}
                          className="btn-primary px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                        >
                          {isGeneratingLoc ? (
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          ) : (
                            <Sparkles className="w-3 h-3 shrink-0" />
                          )}
                          <span>{isGeneratingLoc ? '构想中...' : '生成并微调'}</span>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* 场景卡片列表 */}
              {locations
                .filter((loc) => {
                  const matchType =
                    selectedLocationType === 'all' || loc.type === selectedLocationType;
                  const matchSearch =
                    !locationSearchQuery ||
                    loc.name.toLowerCase().includes(locationSearchQuery.toLowerCase()) ||
                    (loc.summary && loc.summary.toLowerCase().includes(locationSearchQuery.toLowerCase())) ||
                    (loc.description && loc.description.toLowerCase().includes(locationSearchQuery.toLowerCase()));
                  return matchType && matchSearch;
                })
                .map((loc) => {
                  const typeInfo = LOCATION_TYPE_MAP[loc.type] || LOCATION_TYPE_MAP.landmark;
                  const TypeIcon = typeInfo.icon;
                  const isCurrentChapterLocation = activeNode?.location === loc.name;

                  return (
                    <div
                      key={loc.id}
                      className={`p-3 rounded-xl border space-y-2 hover:shadow-xs transition ${
                        isCurrentChapterLocation
                          ? 'bg-[#5671CB]/5 dark:bg-[#5671CB]/10 border-[#5671CB]/40'
                          : 'bg-zinc-50 dark:bg-zinc-800/80 border-zinc-200/90 dark:border-zinc-700/60'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TypeIcon className="w-4 h-4 text-zinc-700 dark:text-zinc-300 shrink-0" />
                          <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100 truncate">
                            {loc.name}
                          </span>
                          {isCurrentChapterLocation && (
                            <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-[#5671CB]/10 text-[#5671CB] dark:text-[#9cb1f7] font-semibold border border-[#5671CB]/30 shrink-0">
                              📍 本章地点
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {loc.scope === 'universe' ? (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 font-semibold border border-purple-200 dark:border-purple-800 shrink-0">
                              🌌 宇宙共享
                            </span>
                          ) : (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-medium shrink-0">
                              📖 本作专属
                            </span>
                          )}
                          <span className={`text-[10px] px-2 py-0.2 rounded-full font-semibold border ${typeInfo.color}`}>
                            {typeInfo.label}
                          </span>
                        </div>
                      </div>

                      <p className="text-zinc-600 dark:text-zinc-400 text-[11px] leading-relaxed">
                        {loc.summary || loc.description || '暂无环境风貌简介'}
                      </p>

                      {/* 势力与规则标签 */}
                      {((loc.factions && loc.factions.length > 0) || (loc.rules && loc.rules.length > 0)) && (
                        <div className="flex flex-wrap gap-1">
                          {loc.factions?.map((fac, fIdx) => (
                            <span
                              key={`fac_${fIdx}`}
                              className="text-[9.5px] px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800"
                            >
                              势力: {fac}
                            </span>
                          ))}
                          {loc.rules?.map((rule, rIdx) => (
                            <span
                              key={`rule_${rIdx}`}
                              className="text-[9.5px] px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
                            >
                              铁律: {rule}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* 生图锚点 Prompt */}
                      {loc.visualAnchorPrompt && (
                        <div className="p-2 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-1">
                          <div className="flex justify-between items-center">
                            <div className="text-[9.5px] text-zinc-400 font-semibold flex items-center gap-1 font-mono uppercase">
                              <Sparkles className="w-3 h-3 text-[#5671CB]" />
                              <span>外观描述</span>
                            </div>
                            <button
                              onClick={() => handleCopy(loc.id, loc.visualAnchorPrompt!)}
                              className="text-[9.5px] text-zinc-500 hover:text-zinc-950 dark:hover:text-zinc-100 font-medium flex items-center gap-0.5 cursor-pointer"
                            >
                              {copiedId === loc.id ? (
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
                          <div className="font-mono text-[9.5px] text-zinc-700 dark:text-zinc-300 break-words bg-zinc-50 dark:bg-zinc-800/80 p-1.5 rounded border border-zinc-200/70 dark:border-zinc-700/60 leading-relaxed max-h-12 overflow-y-auto">
                            {loc.visualAnchorPrompt}
                          </div>
                        </div>
                      )}

                      {/* 底部就近操作栏 (Proximity Actions) */}
                      <div className="flex items-center justify-between pt-1 border-t border-zinc-100 dark:border-zinc-700/40 text-[10px]">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openEditLocationModal(loc)}
                            className="text-[#5671CB] dark:text-[#9cb1f7] hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
                          >
                            <Edit3 className="w-2.5 h-2.5" />
                            <span>编辑场景</span>
                          </button>
                          <button
                            onClick={() => toggleLocationScope(loc.id)}
                            title={loc.scope === 'universe' ? '只在这本书里使用' : '这个系列里的书都能用'}
                            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition cursor-pointer"
                          >
                            {loc.scope === 'universe' ? '转专属' : '升共享'}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {activeNode && !isCurrentChapterLocation && (
                            <button
                              onClick={() => handleSetLocationToChapter(loc.name)}
                              title="将此场景绑定为当前激活章节的发生地点"
                              className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium flex items-center gap-0.5 cursor-pointer"
                            >
                              <MapPin className="w-2.5 h-2.5" />
                              <span>设为本章</span>
                            </button>
                          )}
                          <button
                            onClick={() => insertTextToEditor(`【场景：${loc.name}】`)}
                            title="在当前光标处引用该场景"
                            className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 font-medium flex items-center gap-0.5 cursor-pointer"
                          >
                            <ArrowDownToLine className="w-2.5 h-2.5" />
                            <span>引用</span>
                          </button>
                          {deletingLocationId === loc.id ? (
                            <span className="flex items-center gap-1">
                              <span className="text-rose-500 font-medium">确认删除?</span>
                              <button
                                onClick={() => handleDeleteLocationWithConfirm(loc.id)}
                                className="text-rose-600 font-bold hover:underline cursor-pointer"
                              >
                                是
                              </button>
                              <button
                                onClick={() => setDeletingLocationId(null)}
                                className="text-zinc-400 hover:underline cursor-pointer"
                              >
                                否
                              </button>
                            </span>
                          ) : (
                            <button
                              onClick={() => handleDeleteLocationWithConfirm(loc.id)}
                              className="text-zinc-400 hover:text-rose-500 transition cursor-pointer"
                              title="删除此场景"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

              {locations.length === 0 && (
                <div className="text-center text-zinc-400 p-6 text-xs">
                  暂无场景地点，可点击「新增」或「AI 构想」快速建立世界空间
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="flex-1 overflow-y-auto p-3">
          {currentProject ? (
            <ChapterReviewList />
          ) : (
            <p className="text-xs text-zinc-500 p-6 text-center">先打开一本书，再看这一章的核对清单。</p>
          )}
        </div>
      )}
    </aside>
  );
};

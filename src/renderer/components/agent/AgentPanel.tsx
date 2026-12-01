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
  BookMarked,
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
  ChevronRight,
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
  BookOpen,
  PenLine,
  ListPlus,
  Type,
  Paperclip,
  X,
} from 'lucide-react';
import { useAgentStore, type AgentChatMessage } from '../../stores/agent.store';
import { useProjectStore } from '../../stores/project.store';
import { ChapterReviewList } from './ChapterReviewList';
import { OutlineDraftList } from './OutlineDraftList';
import { MANUSCRIPT_LEAVES_NOTICE, bookPov, bookWritingStyle, insertableDraft, plainReply } from '@shared/manuscript-rules';
import { useLocationStore } from '../../stores/location.store';
import { useSeriesStore } from '../../stores/series.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useUIStore } from '../../stores/ui.store';
import { useNamingStore } from '../../stores/naming.store';
import { showError, showToast } from '../../stores/toast.store';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';
import { Tooltip } from '../common/Tooltip';
import { Button, IconButton, Tabs, Notice, Tag, EmptyState, type TagProps } from '../ui';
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
import { LoreEntriesTab } from './LoreEntriesTab';
import { ProposalInbox, SessionProposalCard } from './ProposalInbox';
import { MemoryBackfillCard } from './MemoryBackfillCard';
import { BranchSwitcher, ClicheNote, TurnProvenance } from './TurnProvenance';
import { replyIsProse } from '@shared/cowrite-provenance';
import type { Axiom, AxiomCategory, CowriteMessageMetadata, LoreEntry, LoreScope } from '@shared/types/index.js';
import { LOCATION_TYPE_LABELS } from '@shared/types/location';

function draftPaused(metadata: CowriteMessageMetadata | undefined): boolean {
  if (!metadata) return false;
  if (metadata.isPaused === true) return true;
  const turn = metadata.turn;
  return Boolean(turn && typeof turn === 'object' && (turn as { status?: string }).status === 'paused');
}

function turnError(message: AgentChatMessage): string {
  if (message.error) return message.error;
  const turn = message.metadata?.turn;
  if (!turn || typeof turn !== 'object' || !('status' in turn) || turn.status !== 'error') return '';
  return 'error' in turn && typeof turn.error === 'string' ? turn.error : '这次生成未完成';
}

type LoreTone = NonNullable<TagProps['tone']>;

const CATEGORY_MAP: Record<string, { label: string; tone: LoreTone }> = {
  power: { label: '力量体系', tone: 'warning' },
  physics: { label: '物理法则', tone: 'accent' },
  geography: { label: '地理空间', tone: 'world' },
  society: { label: '社会阶层', tone: 'story' },
  constraint: { label: '行为红线', tone: 'danger' },
  custom: { label: '世界设定', tone: 'neutral' },
};

const LOCATION_TYPE_MAP: Record<string, { label: string; tone: LoreTone; icon: typeof Castle }> = {
  landmark: { label: LOCATION_TYPE_LABELS.landmark, tone: 'warning', icon: Castle },
  interior: { label: LOCATION_TYPE_LABELS.interior, tone: 'accent', icon: Building },
  exterior: { label: LOCATION_TYPE_LABELS.exterior, tone: 'world', icon: TreePine },
  realm: { label: LOCATION_TYPE_LABELS.realm, tone: 'story', icon: Layers },
};

const ROLE_MAP: Record<string, { label: string; tone: LoreTone }> = {
  protagonist: { label: '主角', tone: 'accent' },
  antagonist: { label: '反派', tone: 'danger' },
  supporting: { label: '配角', tone: 'character' },
  minor: { label: '龙套', tone: 'neutral' },
};

const PROSE_INSPIRATION_CHIPS = [
  { label: '激化冲突', icon: Swords, prompt: '加快节奏，让冲突来得更急一些' },
  { label: '写环境', icon: CloudRain, prompt: '补一点这个场景的光线、声音和气味' },
  { label: '写心理', icon: MessageSquareQuote, prompt: '写写主角此刻心里在想什么' },
  { label: '写对话', icon: Theater, prompt: '写一段有潜台词的对话' },
  { label: '埋线索', icon: Puzzle, prompt: '在这里埋一条不显眼的线索' },
];

const OUTLINE_INSPIRATION_CHIPS = [
  { label: '规划后续大纲', icon: ListTree, prompt: '请写出接下来 3 章的标题和梗概。这只是待确认的草案，不要直接改大纲。' },
  { label: '批量增加章节', icon: Plus, prompt: '请拟后续 3 章的标题和冲突。这只是待确认的草案，不要直接改大纲。' },
  { label: '创建新分卷', icon: Layers, prompt: '请拟下一个分卷的标题和开篇。这只是待确认的草案，不要直接改大纲。' },
  { label: '梳理主线节奏', icon: BrainCircuit, prompt: '看看大纲的主线和节奏：哪里松了，哪些线索还没收。' },
  { label: '设定核对', icon: ShieldCheck, prompt: '核对当前大纲是否和已有规则或主要人物的设定矛盾。' },
];

const TABS = [
  { id: 'chat', label: '助手', icon: Bot },
  { id: 'axioms', label: '设定', icon: ScrollText },
  { id: 'characters', label: '人物', icon: Users },
  { id: 'locations', label: '地点', icon: MapPin },
  { id: 'entries', label: '条目', icon: BookMarked },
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
  const series = useSeriesStore((state) => state.series);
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
    cowriteMode,
    setCowriteMode,
    branches,
    switchToBranch,
    forkFrom,
  } = useAgentStore();
  const {
    toggleRightSidebar,
    isWritingStylePanelOpen,
    setIsWritingStylePanelOpen,
    agentActiveTab: activeTab,
    setAgentActiveTab: setActiveTab,
  } = useUIStore();

  const activeWritingStyle = bookWritingStyle(currentProject, series);
  // 只有属于系列的书才有“共享”这回事；单本书不显示任何共享选项。
  const inSeries = Boolean(currentProject?.seriesId);

  const currentSession = sessions.find((s) => s.id === currentSessionId);

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isCustomModelInput, setIsCustomModelInput] = useState(false);
  const [customModelInput, setCustomModelInput] = useState('');
  const [models, setModels] = useState<ModelMeta[]>(() => getModelsForProvider(activeProvider || 'zai-coding-cn'));
  const [isSyncingModels, setIsSyncingModels] = useState(false);
  const [modelError, setModelError] = useState('');
  const [attachedLoreIds, setAttachedLoreIds] = useState<string[]>([]);
  const [isAttachPickerOpen, setIsAttachPickerOpen] = useState(false);
  const [attachSearch, setAttachSearch] = useState('');
  const [loreEntriesForAttach, setLoreEntriesForAttach] = useState<LoreEntry[]>([]);
  const attachTriggerRef = useRef<HTMLButtonElement>(null);
  const attachMenuRef = useDialog(isAttachPickerOpen, () => setIsAttachPickerOpen(false), attachTriggerRef);
  const attachMenuStyle = useAnchoredPopup(isAttachPickerOpen, attachTriggerRef, attachMenuRef, { width: 280, align: 'start' });
  const modelTriggerRef = useRef<HTMLButtonElement>(null);
  const historyTriggerRef = useRef<HTMLButtonElement>(null);
  const styleTriggerRef = useRef<HTMLButtonElement>(null);
  const modelMenuRef = useDialog(isModelMenuOpen, () => setIsModelMenuOpen(false), modelTriggerRef);
  const historyMenuRef = useDialog(isHistoryOpen, () => setIsHistoryOpen(false), historyTriggerRef);
  const modelMenuStyle = useAnchoredPopup(isModelMenuOpen, modelTriggerRef, modelMenuRef, { width: 275, align: 'start' });
  const historyMenuStyle = useAnchoredPopup(isHistoryOpen, historyTriggerRef, historyMenuRef, { width: 275, align: 'start' });

  // 监听当前作品变化，自动拉取历史会话记录
  useEffect(() => {
    setAttachedLoreIds([]);
    if (currentProject?.id) {
      loadSessions(currentProject.id);
      void window.api.entries
        .list(currentProject.id)
        .then((list) => setLoreEntriesForAttach(list))
        .catch(() => setLoreEntriesForAttach([]));
    } else {
      setLoreEntriesForAttach([]);
    }
  }, [currentProject?.id, loadSessions]);

  useEffect(() => {
    if (!isAttachPickerOpen) return;
    if (currentProject?.id) {
      void window.api.entries
        .list(currentProject.id)
        .then((list) => setLoreEntriesForAttach(list))
        .catch(() => undefined);
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node) &&
        !attachTriggerRef.current?.contains(e.target as Node)
      ) {
        setIsAttachPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isAttachPickerOpen, currentProject?.id, attachMenuRef]);

  const attachableItems = useMemo(() => {
    const items: Array<{ id: string; name: string; kind: '人物' | '地点' | '设定条目' }> = [
      ...characters.map((c) => ({ id: c.id, name: c.name, kind: '人物' as const })),
      ...locations.map((l) => ({ id: l.id, name: l.name, kind: '地点' as const })),
      ...loreEntriesForAttach.map((e) => ({ id: e.id, name: e.name, kind: '设定条目' as const })),
    ];
    return items;
  }, [characters, locations, loreEntriesForAttach]);

  const attachedItems = useMemo(
    () =>
      attachedLoreIds
        .map((id) => attachableItems.find((item) => item.id === id))
        .filter((item): item is { id: string; name: string; kind: '人物' | '地点' | '设定条目' } => Boolean(item)),
    [attachedLoreIds, attachableItems]
  );

  const toggleAttachedLore = (id: string) => {
    setAttachedLoreIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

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
    const onOpenJob = (event: Event) => {
      const detail = (event as CustomEvent<{ mode?: typeof cowriteMode; prompt?: string }>).detail;
      if (detail?.mode) setCowriteMode(detail.mode);
      if (detail?.prompt) {
        setInputText(detail.prompt);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener('archilore:open-agent-job', onOpenJob);
    return () => window.removeEventListener('archilore:open-agent-job', onOpenJob);
  }, [setCowriteMode]);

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
  const [newAxiomScope, setNewAxiomScope] = useState<LoreScope>('project');
  const [isAddingAxiom, setIsAddingAxiom] = useState(false);
  const [editingAxiomId, setEditingAxiomId] = useState<string | null>(null);
  const [deletingAxiomId, setDeletingAxiomId] = useState<string | null>(null);
  const [selectedAxiomCategory, setSelectedAxiomCategory] = useState<string>('all');
  const [axiomSearchQuery, setAxiomSearchQuery] = useState<string>('');
  const [isAxiomPromptOpen, setIsAxiomPromptOpen] = useState(false);
  const [axiomPromptSeed, setAxiomPromptSeed] = useState('');
  const [axiomPromptCategory, setAxiomPromptCategory] = useState<AxiomCategory>('power');
  const [axiomPromptScope, setAxiomPromptScope] = useState<LoreScope>('project');
  const [isGeneratingAxiom, setIsGeneratingAxiom] = useState(false);

  // 角色检索与 AI 构想状态
  const [characterSearchQuery, setCharacterSearchQuery] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all');
  const [deletingCharacterId, setDeletingCharacterId] = useState<string | null>(null);

  // 场景检索与 AI 构想状态
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [selectedLocationType, setSelectedLocationType] = useState<string>('all');
  const [deletingLocationId, setDeletingLocationId] = useState<string | null>(null);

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
    const requestContext = attachedLoreIds.length > 0 ? { attachedLoreIds } : undefined;
    const completed = await generateCowrite(
      currentProject?.id || '',
      activeNode?.id || '',
      submittedText.trim(),
      undefined,
      undefined,
      undefined,
      requestContext
    );
    if (completed) {
      setInputText((current) => (current === submittedText ? '' : current));
    }
  };

  const handleRegenerate = async (msgIndex: number) => {
    if (isGenerating) return;
    let prevUser: (typeof messages)[number] | undefined;
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user') {
        prevUser = messages[i];
        break;
      }
    }
    const promptToUse = prevUser?.content || '请基于前文剧情，换一个角度重新推演接下来的发展';
    showToast('另起一条推演。这一章的正文不会变。', 'info');
    if (prevUser && !prevUser.id.startsWith('usr_')) {
      await forkFrom(prevUser.id, promptToUse);
    } else {
      await generateCowrite(currentProject?.id || '', activeNode?.id || '', promptToUse);
    }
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
      showToast(`规则「${newAxiomTitle.trim()}」已更新`, 'success');
      setEditingAxiomId(null);
    } else {
      await createAxiom(newAxiomTitle.trim(), newAxiomContent.trim(), newAxiomCategory, newAxiomScope);
      showToast(
        `规则「${newAxiomTitle.trim()}」已建立${newAxiomScope === 'series' ? '，系列里的书都能用' : ''}`,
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
    scope?: LoreScope;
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
      showToast('规则已删除', 'success');
    } catch (err) {
      console.error('Delete axiom failed:', err);
      showError('删除规则', err);
    }
  };

  const handleAiGenerateAxiom = async () => {
    if (!currentProject) return;
    setIsGeneratingAxiom(true);
    try {
      showToast('正在起草规则…', 'info');
      const seedText = axiomPromptSeed.trim()
        ? `【设定构思】${axiomPromptSeed.trim()}`
        : '请根据这本书已有的设定，起草一条说明机制、限制和代价的规则。';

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
      setNewAxiomScope(inSeries && proposal.scope === 'series' ? 'series' : 'project');
      setIsAddingAxiom(true);
      showToast(`已起草「${proposal.title}」，核对后再保存`, 'success');
    } catch (err) {
      console.error('Generate axiom failed:', err);
      showError('起草规则', err);
    } finally {
      setIsGeneratingAxiom(false);
    }
  };

  const handleAiPolishAxiom = async () => {
    if (!currentProject) return;
    setIsGeneratingAxiom(true);
    try {
      showToast('正在补全…', 'info');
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
      showToast('已补全，核对后再保存', 'success');
    } catch (err) {
      console.error('Polish axiom failed:', err);
      showError('补全规则', err);
    } finally {
      setIsGeneratingAxiom(false);
    }
  };


  const handleSetLocationToChapter = async (locName: string) => {
    if (!currentProject || !activeNode) return;
    try {
      await updateNode(activeNode.id, {
        projectId: currentProject.id,
        location: locName,
      });
      showToast(`本章地点：${locName}`, 'success');
    } catch (err) {
      showError('设置本章地点', err);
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
    showToast('已复制', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleInsertProse = (text: string) => {
    insertTextToEditor(text);
    showToast('已插入这一章', 'success');
  };

  return (
    <aside aria-label="伴写面板" className="agent-panel inspector w-full h-full min-w-0 flex flex-col select-none text-[13px]">
      <div className="h-12 flex items-center px-2.5 gap-2 shrink-0 border-b border-[var(--separator)]">
        <Tabs fill label="伴写" items={TABS} value={activeTab} onChange={setActiveTab} className="flex-1" />

        <Tooltip content="收起伴写面板" shortcut="⌘+Shift+R" side="left">
          <IconButton label="收起伴写面板" title="" size="sm" onClick={toggleRightSidebar}>
            <PanelRightClose />
          </IconButton>
        </Tooltip>
      </div>

      {/* Tab 1: AI 伴写对话 */}
      {activeTab === 'chat' && (
        <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden relative">
          {currentProject && <ProposalInbox projectId={currentProject.id} />}
          {/* 顶部单行会话与历史管理条 (Refactoring UI 紧凑单行无遮挡设计) */}
          <div className="px-3 pt-2.5 pb-1 flex items-center justify-between gap-1.5 relative select-none">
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
                className="flex min-w-0 h-7 items-center gap-1.5 px-2 rounded-sm text-[var(--label-secondary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] transition-colors cursor-pointer"
                title="对话记录"
              >
                <History className="w-3.5 h-3.5 shrink-0 text-[var(--label-tertiary)]" />
                <span className="font-medium text-[12px] truncate">
                  {currentSession?.title || '新对话'}
                </span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 text-[var(--label-tertiary)] transition-transform ${
                    isHistoryOpen ? 'rotate-180 text-accent-ink' : ''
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
                    className="ui-popover p-2 space-y-1.5 text-xs overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5">
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--label)]">
                        <MessageSquare className="w-3.5 h-3.5 text-[var(--label-tertiary)]" />
                        <span>对话历史记录 ({sessions.length})</span>
                      </span>
                      <Button
                        variant="link"
                        size="sm"
                        onClick={() => {
                          if (currentProject) {
                            createSession(currentProject.id, activeNode?.id || null);
                            showToast('已新建对话', 'info');
                          }
                        }}
                      >
                        <Plus />
                        <span>新建</span>
                      </Button>
                    </div>

                    <div className="max-h-[220px] overflow-y-auto space-y-0.5">
                      {sessions.length === 0 ? (
                        <div className="text-center py-6 text-[12px] text-[var(--label-tertiary)]">
                          还没有对话记录
                        </div>
                      ) : (
                        sessions.map((s) => {
                          const isActive = s.id === currentSessionId;
                          return (
                            <div
                              key={s.id}
                              className={`flex items-center justify-between px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer group ${
                                isActive
                                  ? 'bg-[var(--accent-soft)] text-accent-ink font-semibold'
                                  : 'hover:bg-[var(--fill-tertiary)] text-[var(--label-secondary)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => selectSession(s.id)}
                                aria-current={isActive ? 'true' : undefined}
                                className="min-w-0 flex-1 rounded-sm text-left pr-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                              >
                                <span className="block truncate text-[12.5px] font-medium">
                                  {s.title || '未命名对话'}
                                </span>
                                <span className="block text-[11px] font-normal text-[var(--label-tertiary)] mt-0.5 tabular-nums">
                                  {s.updatedAt?.slice(0, 16).replace('T', ' ')}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (currentProject) {
                                    deleteSession(s.id, currentProject.id);
                                    showToast('已删除对话', 'info');
                                  }
                                }}
                                className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 text-[var(--label-tertiary)] hover:text-[var(--danger-ink)] hover:bg-[var(--danger-soft)] rounded-sm transition cursor-pointer"
                                title="删除这段对话"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
                  className="ui-tag block min-w-0 truncate leading-5"
                  title={`关联章节：${activeNode.title}`}
                >
                  📖 {activeNode.title}
                </span>
              ) : (
                <span
                  className="ui-tag ui-tag--accent"
                  title="没有关联章节，适合规划全书"
                >
                  <Compass />
                  <span>大纲构思</span>
                </span>
              )}

              <IconButton
                label="新对话"
                size="sm"
                onClick={() => {
                  if (currentProject) {
                    createSession(currentProject.id, activeNode?.id || null);
                    showToast('已新建对话', 'info');
                  }
                }}
              >
                <Plus />
              </IconButton>
            </div>
          </div>

          {/* 顶部单行胶囊工具栏：左模型，右文风 (Refactoring UI 紧凑单行无遮挡设计) */}
          <div className="px-3 pb-2.5 border-b border-[var(--separator)] flex items-center justify-between gap-1.5 relative select-none">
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
                className="flex h-7 items-center gap-1.5 px-2 rounded-sm text-[12px] font-medium text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)] transition-colors min-w-0 max-w-full cursor-pointer"
                title="切换模型"
              >
                <Cpu className="w-3.5 h-3.5 text-[var(--label-tertiary)] shrink-0" />
                <span className="truncate">{activeModelMeta?.name || activeModelId || '选择模型'}</span>
                <ChevronDown
                  className={`w-3 h-3 text-[var(--label-tertiary)] shrink-0 transition-transform ${
                    isModelMenuOpen ? 'rotate-180 text-accent-ink' : ''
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
                    className="ui-popover p-3.5 space-y-3 text-xs overflow-hidden"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--label)]">
                        <Sliders className="w-3.5 h-3.5 text-[var(--label-tertiary)]" />
                        <span>伴写模型</span>
                      </span>
                      <Button variant="ghost" size="sm" className="-mr-1.5" onClick={() => setIsModelMenuOpen(false)}>
                        收起
                      </Button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium text-[var(--label-tertiary)]">服务商</label>
                      <select
                        aria-label="服务商"
                        value={activeProvider}
                        onChange={(e) => {
                          const newP = e.target.value;
                          void setActiveProvider(newP);
                          setIsCustomModelInput(false);
                          setCustomModelInput('');
                        }}
                        className="ui-select ui-select--sm"
                      >
                        <option value="zai-coding-cn">智谱 GLM Coding Plan</option>
                        <option value="deepseek">DeepSeek</option>
                        <option value="openai">OpenAI</option>
                        <option value="google">Google Gemini</option>
                        <option value="anthropic">Anthropic Claude</option>
                        <option value="openrouter">OpenRouter</option>
                        <option value="zai">Z.AI Coding Plan</option>
                        <option value="groq">Groq</option>
                        <option value="ollama">Ollama（本地）</option>
                        <option value="custom">自定义端点</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-medium text-[var(--label-tertiary)]">模型</label>
                        <Button
                          variant="link"
                          onClick={handleSyncModels}
                          disabled={isSyncingModels}
                          className="text-[11px] gap-1 [&>svg]:w-3 [&>svg]:h-3"
                          title="从服务商拉取最新列表"
                        >
                          <RefreshCw className={isSyncingModels ? 'animate-spin' : ''} />
                          <span>{isSyncingModels ? '同步中' : '同步模型'}</span>
                        </Button>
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
                        className="ui-select ui-select--sm"
                      >
                        <option value="" disabled>选择模型</option>
                        {models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} {m.tag ? `[${m.tag}]` : m.reasoning ? '（推理）' : ''}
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
                      <Notice tone="danger" role="alert" details={<span className="select-text">{modelError}</span>} detailsLabel="错误详情" className="text-[12px] leading-relaxed">
                        <p>未能获取{activeProvider === 'ollama' ? ' Ollama ' : ''}模型列表。{activeProvider === 'ollama' ? '请确认 Ollama 已启动，再重试。' : '可以重试，或检查这个服务商的配置。'}</p>
                        <div className="mt-1.5 flex gap-3">
                          <Button variant="link" className="text-[12px]" disabled={isSyncingModels} onClick={handleSyncModels}>重试</Button>
                          <Button variant="link" className="text-[12px]" onClick={() => { setIsModelMenuOpen(false); setIsSettingsOpen(true, activeProvider); }}>检查配置</Button>
                        </div>
                      </Notice>
                    )}

                    {isCustomModelInput && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={customModelInput}
                          onChange={(e) => setCustomModelInput(e.target.value)}
                          placeholder="模型名称"
                          className="ui-input ui-input--sm ui-input--mono min-w-0 flex-1"
                        />
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            if (customModelInput.trim()) {
                              setActiveModel(activeProvider, customModelInput.trim());
                              setIsModelMenuOpen(false);
                              showToast(`已切换到 ${customModelInput.trim()}`, 'success');
                            }
                          }}
                        >
                          确认
                        </Button>
                      </div>
                    )}
                  </motion.div>
                )}
                </AnimatePresence>,
                document.body,
              )}
            </div>

            {/* 右侧：文风与人称胶囊 */}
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
                className="flex h-7 items-center gap-1.5 px-2 rounded-sm text-[12px] font-medium text-[var(--label-secondary)] hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)] transition-colors min-w-0 max-w-full cursor-pointer"
                title={inSeries ? '调整系列文风和这本书的人称' : '调整这本书的文风和人称'}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                <span className="truncate">{activeStylePresetTitle} · {povShortLabel}</span>
                <ChevronDown
                  className={`w-3 h-3 text-[var(--label-tertiary)] shrink-0 transition-transform ${
                    isWritingStylePanelOpen ? 'rotate-180 text-accent-ink' : ''
                  }`}
                />
              </button>

              {/* 文风浮层，点击外部关闭 */}
              <WritingStylePanel
                isOpen={isWritingStylePanelOpen}
                anchorRef={styleTriggerRef}
                onClose={() => setIsWritingStylePanelOpen(false)}
              />
            </div>
          </div>

          <div aria-label="伴写消息" className="flex-1 min-h-0 min-w-0 overflow-y-auto px-4 py-5 space-y-6">
            {/* 未打开作品时的灵感导引卡片 */}
            {!currentProject && (
              <EmptyState
                icon={<BookOpen />}
                title="还没有打开作品"
                description="打开已有作品，或开始一部新作品。"
                action={
                  <Button size="sm" onClick={() => useProjectStore.getState().startNewProject()}>
                    
                    <span>开始新作品</span>
                  </Button>
                }
              />
            )}

            {currentProject && !isGenerating && !messages.some((message) => message.role === 'user') && <div className="companion-start">
              <span className="companion-start-mark" aria-hidden="true"><PenLine size={18} /></span>
              <h3>这一段，我们一起写</h3>
              <p>说说接下来发生什么，AI 会先给你一版草稿。</p>
              {['帮我构思这一章的开场', '根据当前情节续写下一段', '检查这一章与已有设定是否矛盾'].map((prompt) => <button type="button" key={prompt}
                onClick={() => { setInputText(prompt); inputRef.current?.focus(); }}>{prompt}<ChevronRight size={14} /></button>)}
            </div>}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`min-w-0 flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`min-w-0 select-text leading-[1.8] whitespace-pre-wrap [overflow-wrap:anywhere] text-[13px] ${
                    m.role === 'user'
                      ? 'max-w-[92%] rounded-lg bg-[var(--fill-tertiary)] px-3.5 py-2.5 text-[var(--label)]'
                      : 'w-full text-[var(--label)]'
                  }`}
                >
                  {m.content ? (
                    plainReply(m.content)
                  ) : isGenerating && m === messages[messages.length - 1] ? (
                    <div className="flex items-center gap-2 text-[var(--label-tertiary)] py-0.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--label-tertiary)]" />
                      <span>正在写…</span>
                    </div>
                  ) : (
                    !turnError(m) && <span className="text-[var(--label-tertiary)]">{draftPaused(m.metadata) ? '已暂停，尚未生成正文' : '本轮没有正文'}</span>
                  )}
                </div>
                {m.role === 'user' && (
                  <BranchSwitcher info={branches[m.id]} disabled={isGenerating} onSwitch={(id) => void switchToBranch(id)} />
                )}
                {m.role === 'assistant' && !isGenerating && <TurnProvenance packet={m.metadata?.turn?.packet} />}
                {m.role === 'assistant' && !isGenerating && <ClicheNote cliches={m.metadata?.turn?.cliches} />}
                {turnError(m) && (
                  <Notice
                    tone="danger"
                    role="status"
                    details={<span className="select-text">{turnError(m)}</span>}
                    detailsLabel="错误详情"
                    className="w-full mt-2 text-[12px] leading-relaxed"
                  >
                    <p>{m.content ? '这次生成未完成，已有草稿已保留。' : '这次未能生成草稿。'}可以检查模型后重试。</p>
                    <Button variant="link" className="mt-1 text-[12px]" onClick={() => setIsModelMenuOpen(true)}>检查模型</Button>
                  </Notice>
                )}
                {m.role === 'assistant' && Array.isArray((m.metadata as { omissions?: string[] } | undefined)?.omissions) &&
                  ((m.metadata as { omissions?: string[] }).omissions || []).length > 0 && (
                    <p className="max-w-[95%] mt-1.5 text-[11px] leading-relaxed text-[var(--label-tertiary)]">
                      {((m.metadata as { omissions: string[] }).omissions).join('。')}
                    </p>
                  )}
                {m.role === 'assistant' && Boolean((m.metadata as { retriedAfterContextExceeded?: boolean } | undefined)?.retriedAfterContextExceeded) && (
                  <p className="max-w-[95%] mt-1.5 text-[11px] leading-relaxed text-[var(--label-tertiary)]">材料太长，已精简后重试</p>
                )}
                {m.role === 'assistant' && isGenerating && (m.metadata as { toolLabel?: string } | undefined)?.toolLabel && (
                  <p className="max-w-[95%] mt-1.5 text-[11px] leading-relaxed text-[var(--label-tertiary)]">{(m.metadata as { toolLabel: string }).toolLabel}</p>
                )}

                {/* 角色提议卡 (Character Proposals) */}
                {m.role === 'assistant' && m.metadata?.proposals && Array.isArray(m.metadata.proposals) && (
                  <div className="w-full min-w-0 space-y-3 mt-3">
                    {m.metadata.proposals.map((prop, pIdx) => (
                      <CharacterProposalCard
                        messageId={m.id}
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
                        messageId={m.id}
                        key={`loc_prop_${m.id}_${pIdx}_${prop.name}`}
                        proposal={prop}
                      />
                    ))}
                  </div>
                )}
                {m.role === 'assistant' && Array.isArray((m.metadata as { foreshadowingProposals?: unknown[] } | undefined)?.foreshadowingProposals) &&
                  ((m.metadata as { foreshadowingProposals: Array<{ nodeId: string; action: 'plant' | 'payoff'; description: string; linkedForeshadowId?: string }> }).foreshadowingProposals).map((prop) => (
                    <ForeshadowConfirm key={`fs_${m.id}_${prop.nodeId}_${prop.description}`} proposal={prop} messageId={m.id} />
                  ))}
                {m.role === 'assistant' && (['entryProposals', 'stateProposals', 'outlineChanges'] as const).flatMap((key) => {
                  const list = (m.metadata as Record<string, unknown> | undefined)?.[key];
                  if (!Array.isArray(list)) return [];
                  return (list as Array<{ proposalId?: string; kind?: string; payload?: Record<string, unknown> }>)
                    .filter((item) => typeof item.proposalId === 'string' && item.payload)
                    .map((item) => {
                      const defaultKind =
                        key === 'entryProposals' ? 'entry' : key === 'stateProposals' ? 'state' : 'outline_change';
                      const resolvedKind = (item.kind ?? defaultKind) as import('@shared/types/index.js').ProposalKind;
                      return (
                        <SessionProposalCard
                          key={`${key}_${item.proposalId}`}
                          proposalId={item.proposalId as string}
                          kind={resolvedKind}
                          payload={item.payload as Record<string, unknown>}
                        />
                      );
                    });
                })}
                {m.role === 'assistant' && Array.isArray((m.metadata as { outlineDeletions?: unknown[] } | undefined)?.outlineDeletions) &&
                  ((m.metadata as { outlineDeletions: Array<{ nodeId: string; title: string }> }).outlineDeletions).map((prop) => (
                    <OutlineDeletionConfirm key={`del_${m.id}_${prop.nodeId}`} proposal={prop} messageId={m.id} />
                  ))}

                {/* 已有大纲提议卡时，不再从回复文字里另列章节，免得同一批章节有两个入口 */}
                {m.role === 'assistant' &&
                  !((m.metadata as { outlineChanges?: unknown[] } | undefined)?.outlineChanges?.length) && (
                    <OutlineDraftList text={m.content} />
                  )}

                {m.role === 'assistant' && m.id !== 'init' && !isGenerating && draftPaused(m.metadata) && (
                  <div className="mt-2 flex w-full items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[var(--label-tertiary)]">
                      <Pause className="h-3 w-3 shrink-0" />已暂停
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => resumeCowrite(m.id)}
                      title="接着写刚才停下的草稿，已有内容保留"
                    >
                      <Play />继续写草稿
                    </Button>
                  </div>
                )}
                {m.role === 'assistant' && m.id !== 'init' && !m.id.startsWith('welcome_') && Boolean(m.content?.trim()) && !isGenerating && (
                  <div className="mt-1.5 flex w-full flex-wrap items-center justify-end gap-2 text-[11px] text-[var(--label-tertiary)]">
                    {(() => {
                      const prose = replyIsProse(m.metadata?.turn?.mode) ? insertableDraft(m.content) : null;
                      if (prose && currentProject && activeNode) {
                        return (
                          <Button
                            variant="tinted"
                            size="sm"
                            onClick={() => handleInsertProse(prose)}
                            title="插入到光标处"
                          >
                            <ArrowDownToLine />插入正文
                          </Button>
                        );
                      }
                      return null;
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

          <div className="shrink-0 px-3 pb-3 pt-1">
            <div className="composer rounded-lg bg-[var(--content)] p-2.5">
              {attachedItems.length > 0 && (
                <div className="mb-1.5 flex flex-wrap items-center gap-1">
                  {attachedItems.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 rounded-sm bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] text-accent-ink"
                    >
                      <span className="opacity-70">{item.kind}</span>
                      <span className="font-medium max-w-[120px] truncate">{item.name}</span>
                      <button
                        type="button"
                        aria-label={`移除附带设定 ${item.name}`}
                        onClick={() => toggleAttachedLore(item.id)}
                        className="hover:opacity-70 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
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
                className="block w-full min-w-0 resize-none bg-transparent px-1 py-0.5 text-[13px] leading-relaxed outline-none focus-visible:outline-none placeholder:text-[var(--label-tertiary)]"
              />
              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 min-w-0">
                <select
                  aria-label="这一轮做什么"
                  value={cowriteMode}
                  onChange={(e) => setCowriteMode(e.target.value as typeof cowriteMode)}
                  disabled={isGenerating}
                  className="ui-select ui-select--sm w-auto min-h-[28px] py-1 pl-2.5 bg-[var(--fill-tertiary)] shadow-none text-[var(--label-secondary)]"
                  title="这一轮做什么：决定带上哪些材料、能用哪些工具"
                >
                  <option value="chat">对话</option>
                  <option value="draft">续写</option>
                  <option value="plan">规划</option>
                  <option value="expand">往下展开</option>
                  <option value="brainstorm">构思</option>
                  <option value="ask">查设定</option>
                  <option value="check">核对</option>
                  <option value="reconcile">对照大纲</option>
                  <option value="read">试读本章</option>
                </select>
                <AgentActionMenu
                  label="常用要求"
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
                  <ListPlus className="h-3.5 w-3.5 shrink-0" />常用要求<ChevronDown className="h-3 w-3 shrink-0" />
                </AgentActionMenu>
                {currentProject && attachableItems.length > 0 && (
                  <Tooltip content="这一轮额外带入的人物、地点或设定条目" side="top">
                    <button
                      ref={attachTriggerRef}
                      type="button"
                      disabled={isGenerating}
                      aria-label="附带设定"
                      aria-expanded={isAttachPickerOpen}
                      onClick={() => {
                        setIsAttachPickerOpen(!isAttachPickerOpen);
                        setAttachSearch('');
                      }}
                      className={`btn-ghost h-7 px-2 text-[12px] flex items-center gap-1 shrink-0 ${
                        attachedItems.length > 0 || isAttachPickerOpen ? 'is-open text-accent-ink' : ''
                      }`}
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      <span>附带</span>
                      {attachedItems.length > 0 && (
                        <span className="text-[11px] tabular-nums">{attachedItems.length}</span>
                      )}
                    </button>
                  </Tooltip>
                )}
                {isAttachPickerOpen &&
                  createPortal(
                    <div
                      ref={attachMenuRef}
                      role="dialog"
                      aria-label="选择本轮附带设定"
                      tabIndex={-1}
                      style={{
                        ...attachMenuStyle,
                        visibility: typeof attachMenuStyle.top === 'number' ? 'visible' : 'hidden',
                      }}
                      className="ui-popover popover-panel max-h-72 flex flex-col gap-2 text-[12px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--label)]">本轮附带设定</span>
                        {attachedLoreIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setAttachedLoreIds([])}
                            className="text-[11px] text-[var(--label-tertiary)] hover:text-[var(--label)] cursor-pointer"
                          >
                            清空
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        aria-label="筛选附带设定"
                        value={attachSearch}
                        onChange={(e) => setAttachSearch(e.target.value)}
                        placeholder="搜索人物、地点或条目…"
                        className="ui-input ui-input--sm"
                      />
                      <div className="overflow-y-auto space-y-1 max-h-48">
                        {attachableItems
                          .filter((item) =>
                            !attachSearch.trim()
                              ? true
                              : item.name.toLowerCase().includes(attachSearch.trim().toLowerCase()) ||
                                item.kind.includes(attachSearch.trim())
                          )
                          .map((item) => {
                            const checked = attachedLoreIds.includes(item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => toggleAttachedLore(item.id)}
                                className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition cursor-pointer ${
                                  checked
                                    ? 'bg-[var(--accent-soft)] text-accent-ink font-medium'
                                    : 'text-[var(--label-secondary)] hover:bg-[var(--fill-quaternary)] hover:text-[var(--label)]'
                                }`}
                              >
                                <span className="truncate">{item.name}</span>
                                <span className="flex items-center gap-1.5 shrink-0 text-[11px] opacity-75">
                                  <span>{item.kind}</span>
                                  {checked && <Check className="h-3.5 w-3.5" />}
                                </span>
                              </button>
                            );
                          })}
                      </div>
                    </div>,
                    document.body
                  )}
                </div>
                {isGenerating ? (
                  <Button size="sm" className="shrink-0 [&>svg]:w-3 [&>svg]:h-3" onClick={abortCowrite}>
                    <Square className="fill-current" />停止
                  </Button>
                ) : !activeModelId ? (
                  <Button size="sm" className="shrink-0" onClick={() => setIsModelMenuOpen(true)}>
                    选择模型
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    className="shrink-0"
                    onClick={handleSendMessage}
                    disabled={!inputText.trim()}
                    title="Enter 发送 · Shift+Enter 换行"
                  >
                    <Send />发送
                  </Button>
                )}
              </div>
            </div>
            <details className="group mt-2 px-1 text-[11px] leading-relaxed text-[var(--label-tertiary)]">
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
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!currentProject ? (
            <EmptyState
              icon={<ScrollText />}
              title="还没有打开作品"
              description="规则记下正文不能写反的设定。先打开或新建一本书。"
              action={
                <Button variant="primary" size="sm" onClick={() => useProjectStore.getState().createBlankProject('未命名小说', 'novel')}>
                  新建空白作品
                </Button>
              }
            />
          ) : (
            <>
              {/* 头部操作栏 */}
              <div className="flex justify-between items-center min-w-0">
                <span className="text-[var(--label)] text-[13px] font-semibold flex items-center gap-2 shrink-0 whitespace-nowrap">
                  <span>规则</span>
                  <span className="text-[11px] font-normal text-[var(--label-tertiary)] tabular-nums">
                    {(currentProject?.axioms || []).length}
                  </span>
                </span>
                <Button
                  variant={isAddingAxiom && !editingAxiomId ? 'ghost' : 'primary'}
                  size="sm"
                  className="shrink-0"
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
                >
                  <Plus />
                  <span>{isAddingAxiom && !editingAxiomId ? '收起' : '新增规则'}</span>
                </Button>
              </div>

              <div className="flex justify-end">
                <AgentActionMenu label="设定工具" items={[
                  { label: '起草规则', icon: Sparkles, active: isAxiomPromptOpen, onSelect: () => {
                    setIsAxiomPromptOpen(!isAxiomPromptOpen);
                    if (!isAxiomPromptOpen) { setIsAddingAxiom(false); setEditingAxiomId(null); }
                  } },
                  { label: '帮忙起名', icon: Type, onSelect: () => useNamingStore.getState().openNamingForge('technique') },
                  { label: '核对设定', icon: ShieldAlert, onSelect: () => setActiveTab('audit') },
                ]}>更多工具</AgentActionMenu>
              </div>

              {/* 设定搜索与分类过滤 */}
              {currentProject.axioms.length > 0 && <div className="space-y-2 pb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--label-tertiary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="搜索规则…"
                    value={axiomSearchQuery}
                    onChange={(e) => setAxiomSearchQuery(e.target.value)}
                    className="ui-input ui-input--sm pl-8"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[12px]">
                  {['all', 'power', 'physics', 'geography', 'society', 'constraint'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedAxiomCategory(cat)}
                      className={`h-6 px-2.5 rounded-sm transition-colors shrink-0 cursor-pointer ${
                        selectedAxiomCategory === cat
                          ? 'bg-[var(--fill-secondary)] text-[var(--label)] font-medium'
                          : 'text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-quaternary)]'
                      }`}
                    >
                      {cat === 'all' ? '全部' : CATEGORY_MAP[cat]?.label || cat}
                    </button>
                  ))}
                </div>
              </div>}

              {/* AI 世界设定智能构想展开面板 */}
              <AnimatePresence>
                {isAxiomPromptOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="ui-card ui-card--flat p-3.5 space-y-2.5 overflow-hidden"
                  >
                    <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--label)]">
                      <span className="flex items-center gap-1.5">
                        
                        <span>让 AI 起草规则</span>
                      </span>
                      <Button variant="ghost" size="sm" className="-mr-1.5" onClick={() => setIsAxiomPromptOpen(false)}>
                        收起
                      </Button>
                    </div>
                    <input
                      type="text"
                      placeholder="写下想法，比如：渡劫时的雷罚。也可以留空，让 AI 起草"
                      value={axiomPromptSeed}
                      onChange={(e) => setAxiomPromptSeed(e.target.value)}
                      className="ui-input ui-input--sm"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={axiomPromptCategory}
                        onChange={(e) => setAxiomPromptCategory(e.target.value as AxiomCategory)}
                        className="ui-select ui-select--sm"
                      >
                        <option value="power">力量体系</option>
                        <option value="physics">物理法则</option>
                        <option value="geography">地理空间</option>
                        <option value="society">社会阶层</option>
                        <option value="constraint">行为红线</option>
                      </select>
                      {inSeries && (
                        <select
                          value={axiomPromptScope}
                          aria-label="共享范围"
                          onChange={(e) => setAxiomPromptScope(e.target.value === 'series' ? 'series' : 'project')}
                          className="ui-select ui-select--sm"
                        >
                          <option value="project">仅本书</option>
                          <option value="series">系列里的书都能用</option>
                        </select>
                      )}
                    </div>
                    <div className="flex justify-end items-center gap-2 pt-1">
                      <Button variant="ghost" size="sm" onClick={() => setIsAxiomPromptOpen(false)}>
                        取消
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isGeneratingAxiom}
                        onClick={handleAiGenerateAxiom}
                      >
                        {isGeneratingAxiom ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Sparkles />
                        )}
                        <span>{isGeneratingAxiom ? '正在起草…' : '生成草案'}</span>
                      </Button>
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
                    className="ui-card ui-card--flat p-3.5 space-y-2.5 overflow-hidden"
                  >
                    <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--label)]">
                      <span className="flex items-center gap-1.5">
                        <ScrollText className="w-3.5 h-3.5 text-[var(--label-tertiary)] shrink-0" />
                        <span>{editingAxiomId ? '编辑规则' : '新增规则'}</span>
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-mr-1.5"
                        onClick={() => {
                          setIsAddingAxiom(false);
                          setEditingAxiomId(null);
                        }}
                      >
                        收起
                      </Button>
                    </div>
                    <input
                      type="text"
                      placeholder="规则名称，例如：灵力守恒"
                      value={newAxiomTitle}
                      onChange={(e) => setNewAxiomTitle(e.target.value)}
                      className="ui-input ui-input--sm"
                    />
                    <textarea
                      rows={3}
                      placeholder="这条规则说什么：机制、限制、触发条件和代价"
                      value={newAxiomContent}
                      onChange={(e) => setNewAxiomContent(e.target.value)}
                      className="ui-textarea min-h-0 text-[12px] resize-none"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newAxiomCategory}
                        onChange={(e) => setNewAxiomCategory(e.target.value as AxiomCategory)}
                        className="ui-select ui-select--sm"
                      >
                        <option value="power">力量体系</option>
                        <option value="physics">物理法则</option>
                        <option value="geography">地理空间</option>
                        <option value="society">社会阶层</option>
                        <option value="constraint">行为红线</option>
                      </select>
                      {inSeries && (
                        <select
                          value={newAxiomScope}
                          aria-label="共享范围"
                          onChange={(e) => setNewAxiomScope(e.target.value === 'series' ? 'series' : 'project')}
                          className="ui-select ui-select--sm"
                        >
                          <option value="project">仅本书</option>
                          <option value="series">系列里的书都能用</option>
                        </select>
                      )}
                    </div>
                    <div className="flex justify-between items-center pt-1 gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="-ml-1.5 text-accent-ink"
                        onClick={handleAiPolishAxiom}
                        disabled={isGeneratingAxiom}
                        title="根据标题或草稿，让 AI 补全机制、限制和代价"
                      >
                        {isGeneratingAxiom ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Sparkles />
                        )}
                        <span>{isGeneratingAxiom ? '正在补全…' : '补全'}</span>
                      </Button>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setIsAddingAxiom(false);
                            setEditingAxiomId(null);
                          }}
                        >
                          取消
                        </Button>
                        <Button variant="primary" size="sm" onClick={handleCreateOrUpdateAxiom}>
                          {editingAxiomId ? '保存修改' : '保存'}
                        </Button>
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
                        className="ui-card ui-card--flat p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-semibold text-[13.5px] text-[var(--label)] truncate">
                              {idx + 1}. {ax.title}
                            </span>
                            {inSeries && ax.scope === 'series' && (
                              <Tag tone="accent" className="shrink-0">系列共享</Tag>
                            )}
                          </div>
                          <Tag tone={catInfo.tone} className="shrink-0">
                            {catInfo.label}
                          </Tag>
                        </div>
                        <p className="text-[var(--label-secondary)] leading-[1.75] text-[12px]">
                          {ax.content}
                        </p>
                        <div className="flex justify-between items-center pt-1 text-[12px]">
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              variant="link"
                              className="text-[12px] gap-1"
                              onClick={() => handleStartEditAxiom(ax)}
                            >
                              <Edit3 className="w-3 h-3 shrink-0" />
                              <span>编辑</span>
                            </Button>
                            {inSeries && (
                              <button
                                onClick={() => toggleAxiomScope(ax.id)}
                                className="text-[var(--label-tertiary)] hover:text-[var(--label)] transition cursor-pointer shrink-0 whitespace-nowrap"
                                title={ax.scope === 'series' ? '系列里的其他书将看不到它' : '系列里的其他书也能用它'}
                              >
                                {ax.scope === 'series' ? '改为仅本书' : '与系列共享'}
                              </button>
                            )}
                          </div>
                          <select
                            aria-label={`${ax.title}：AI 带入`}
                            value={ax.contextMode ?? 'always'}
                            onChange={(e) => void updateAxiom(ax.id, { contextMode: e.target.value as 'always' | 'auto' | 'never' })}
                            className="h-6 rounded-sm bg-transparent px-1 text-[11px] text-[var(--label-tertiary)] hover:bg-[var(--fill-tertiary)] cursor-pointer"
                            title="伴写什么时候带上这条规则"
                          >
                            <option value="always">每轮带上</option>
                            <option value="auto">提到时带上</option>
                            <option value="never">从不带上</option>
                          </select>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() =>
                                insertTextToEditor(`\n【规则：${ax.title}】${ax.content}\n`)
                              }
                              className="text-[var(--label-secondary)] hover:text-[var(--label)] font-medium flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                              title="插入到光标处"
                            >
                              <ArrowDownToLine className="w-3 h-3 shrink-0" />
                              <span>插入</span>
                            </button>
                            {deletingAxiomId === ax.id ? (
                              <span className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                                <span className="text-[var(--danger-ink)] font-medium">删除？</span>
                                <button
                                  onClick={() => handleDeleteAxiomWithConfirm(ax.id)}
                                  className="text-[var(--danger-ink)] font-semibold hover:underline cursor-pointer"
                                >
                                  删除
                                </button>
                                <button
                                  onClick={() => setDeletingAxiomId(null)}
                                  className="text-[var(--label-tertiary)] hover:underline cursor-pointer"
                                >
                                  取消
                                </button>
                              </span>
                            ) : (
                              <IconButton
                              label="删除这条规则"
                              size="sm"
                              tone="danger"
                              className="w-6 h-6 [&>svg]:w-3.5 [&>svg]:h-3.5"
                              onClick={() => setDeletingAxiomId(ax.id)}
                            >
                              <Trash2 />
                            </IconButton>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
              ) : (
                <div className="material-empty material-empty--story"><ScrollText aria-hidden="true" /><p>还没有规则</p><span>写下正文不能写反的设定，比如修炼的代价。</span></div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 3: 角色卡片 */}
      {activeTab === 'characters' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!currentProject ? (
            <EmptyState
              icon={<Users />}
              title="还没有打开作品"
              description="打开一本书后，在这里管理人物。"
            />
          ) : (
            <>
              {/* 头部操作栏 */}
              <div className="flex justify-between items-center min-w-0">
                <span className="text-[var(--label)] text-[13px] font-semibold flex items-center gap-2 shrink-0 whitespace-nowrap">
                  <span>人物</span>
                  <span className="text-[11px] font-normal text-[var(--label-tertiary)] tabular-nums">
                    {characters.length}
                  </span>
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  className="shrink-0"
                  onClick={(event) => { event.currentTarget.focus(); openCreateCharacterModal(); }}
                >
                  <Plus />
                  <span>构思人物</span>
                </Button>
              </div>

              <div className="flex justify-end">
                <AgentActionMenu label="人物工具" items={[
                  { label: '从正文提取', icon: Search, onSelect: () => setIsEntityExtractorOpen(true) },
                  { label: '帮忙起名', icon: Type, onSelect: () => useNamingStore.getState().openNamingForge('character') },
                ]}>更多工具</AgentActionMenu>
              </div>

              {/* 角色搜索与角色定位筛选 */}
              {characters.length > 0 && <div className="space-y-2 pb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--label-tertiary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="搜索人物…"
                    value={characterSearchQuery}
                    onChange={(e) => setCharacterSearchQuery(e.target.value)}
                    className="ui-input ui-input--sm pl-8"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[12px]">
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
                      className={`h-6 px-2.5 rounded-sm transition-colors shrink-0 cursor-pointer ${
                        selectedRoleFilter === roleItem.id
                          ? 'bg-[var(--fill-secondary)] text-[var(--label)] font-medium'
                          : 'text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-quaternary)]'
                      }`}
                    >
                      {roleItem.label}
                    </button>
                  ))}
                </div>
              </div>}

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
                      className="ui-card ui-card--flat p-3.5 space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <User className="w-4 h-4 text-[var(--character-ink)] shrink-0" />
                          <span className="font-semibold text-[14px] text-[var(--label)] truncate">
                            {char.name}
                          </span>
                          {char.aliases && char.aliases.length > 0 && (
                            <span className="text-[11px] text-[var(--label-tertiary)] truncate max-w-[80px]">
                              ({char.aliases[0]})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {inSeries && char.scope === 'series' && (
                            <Tag tone="accent" className="shrink-0">系列共享</Tag>
                          )}
                          <Tag tone={roleInfo.tone} className="shrink-0">
                            {roleInfo.label}
                          </Tag>
                        </div>
                      </div>

                      <p className="text-[var(--label-secondary)] text-[12px] leading-[1.75]">
                        {char.summary || '还没有简介'}
                      </p>

                      {/* 性格特质标签 */}
                      {char.personality && char.personality.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {char.personality.map((trait, tIdx) => (
                            <Tag key={tIdx}>{trait}</Tag>
                          ))}
                        </div>
                      )}

                      {/* 生图锚点 Prompt */}
                      {char.visualAnchorPrompt && (
                        <div className="p-2.5 bg-[var(--surface)] rounded-md space-y-1.5">
                          <div className="flex justify-between items-center">
                            <div className="ui-eyebrow flex items-center gap-1">
                              
                              <span>外观描述</span>
                            </div>
                            <button
                              onClick={() => handleCopy(char.id, char.visualAnchorPrompt!)}
                              className="text-[11px] text-[var(--label-tertiary)] hover:text-[var(--label)] font-medium flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === char.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[var(--success-ink)]" />
                                  <span className="text-[var(--success-ink)]">已复制</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>复制</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="font-mono text-[11px] text-[var(--label-secondary)] break-words leading-relaxed max-h-12 overflow-y-auto">
                            {char.visualAnchorPrompt}
                          </div>
                        </div>
                      )}

                      {/* 底部就近操作栏 (Proximity Actions) */}
                      <div className="flex items-center justify-between pt-1 text-[12px]">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="link"
                            className="text-[12px] gap-1"
                            onClick={() => openEditCharacterModal(char)}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>编辑档案</span>
                          </Button>
                          {inSeries && (
                            <button
                              onClick={() => toggleCharacterScope(char.id)}
                              title={char.scope === 'series' ? '系列里的其他书将看不到它' : '系列里的其他书也能用它'}
                              className="text-[var(--label-tertiary)] hover:text-[var(--label)] transition cursor-pointer"
                            >
                              {char.scope === 'series' ? '改为仅本书' : '与系列共享'}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => insertTextToEditor(` @${char.name} `)}
                            title="插入到光标处"
                            className="text-[var(--label-secondary)] hover:text-[var(--label)] font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>插入</span>
                          </button>
                          {deletingCharacterId === char.id ? (
                            <span className="flex items-center gap-1">
                              <span className="text-[var(--danger-ink)] font-medium">删除？</span>
                              <button
                                onClick={() => handleDeleteCharacterWithConfirm(char.id)}
                                className="text-[var(--danger-ink)] font-semibold hover:underline cursor-pointer"
                              >
                                删除
                              </button>
                              <button
                                onClick={() => setDeletingCharacterId(null)}
                                className="text-[var(--label-tertiary)] hover:underline cursor-pointer"
                              >
                                取消
                              </button>
                            </span>
                          ) : (
                            <IconButton
                              label="删除这个人物"
                              size="sm"
                              tone="danger"
                              className="w-6 h-6 [&>svg]:w-3.5 [&>svg]:h-3.5"
                              onClick={() => handleDeleteCharacterWithConfirm(char.id)}
                            >
                              <Trash2 />
                            </IconButton>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

              {characters.length === 0 && (
                <div className="material-empty material-empty--character"><Users aria-hidden="true" /><p>还没有人物</p><span>描述人物想法，让 AI 帮你展开人设，确认后保存。</span></div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab: 地理空间与场景库 */}
      {activeTab === 'locations' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!currentProject ? (
            <EmptyState
              icon={<MapPin />}
              title="还没有打开作品"
              description="打开一本书后，在这里管理地点。"
            />
          ) : (
            <>
              {/* 头部操作栏 */}
              <div className="flex justify-between items-center min-w-0">
                <span className="text-[var(--label)] text-[13px] font-semibold flex items-center gap-2 shrink-0 whitespace-nowrap">
                  <span>地点</span>
                  <span className="text-[11px] font-normal text-[var(--label-tertiary)] tabular-nums">
                    {locations.length}
                  </span>
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  className="shrink-0"
                  onClick={(event) => { event.currentTarget.focus(); openCreateLocationModal(); }}
                >
                  <Plus />
                  <span>构思地点</span>
                </Button>
              </div>

              <div className="flex justify-end">
                <AgentActionMenu label="地点工具" items={[
                  { label: '从正文提取', icon: Search, onSelect: () => setIsEntityExtractorOpen(true) },
                  { label: '帮忙起名', icon: Type, onSelect: () => useNamingStore.getState().openNamingForge('location') },
                ]}>更多工具</AgentActionMenu>
              </div>

              {/* 场景搜索与类型筛选 */}
              {locations.length > 0 && <div className="space-y-2 pb-1">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--label-tertiary)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="搜索地点…"
                    value={locationSearchQuery}
                    onChange={(e) => setLocationSearchQuery(e.target.value)}
                    className="ui-input ui-input--sm pl-8"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto py-0.5 scrollbar-none text-[12px]">
                  {[
                    { id: 'all', label: '全部' },
                    { id: 'landmark', label: LOCATION_TYPE_LABELS.landmark },
                    { id: 'interior', label: LOCATION_TYPE_LABELS.interior },
                    { id: 'exterior', label: LOCATION_TYPE_LABELS.exterior },
                    { id: 'realm', label: LOCATION_TYPE_LABELS.realm },
                  ].map((typeItem) => (
                    <button
                      key={typeItem.id}
                      onClick={() => setSelectedLocationType(typeItem.id)}
                      className={`h-6 px-2.5 rounded-sm transition-colors shrink-0 cursor-pointer ${
                        selectedLocationType === typeItem.id
                          ? 'bg-[var(--fill-secondary)] text-[var(--label)] font-medium'
                          : 'text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-quaternary)]'
                      }`}
                    >
                      {typeItem.label}
                    </button>
                  ))}
                </div>
              </div>}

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
                      className={`ui-card ui-card--flat p-3.5 space-y-2 ${
                        isCurrentChapterLocation ? 'bg-[var(--accent-soft)]' : ''
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TypeIcon className="w-4 h-4 text-[var(--world-ink)] shrink-0" />
                          <span className="font-semibold text-[14px] text-[var(--label)] truncate">
                            {loc.name}
                          </span>
                          {isCurrentChapterLocation && (
                            <Tag tone="accent" className="shrink-0">本章地点</Tag>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {inSeries && loc.scope === 'series' && (
                            <Tag tone="accent" className="shrink-0">系列共享</Tag>
                          )}
                          <Tag tone={typeInfo.tone} className="shrink-0">
                            {typeInfo.label}
                          </Tag>
                        </div>
                      </div>

                      <p className="text-[var(--label-secondary)] text-[12px] leading-[1.75]">
                        {loc.summary || loc.description || '还没有简介'}
                      </p>

                      {/* 势力与规则标签 */}
                      {((loc.factions && loc.factions.length > 0) || (loc.rules && loc.rules.length > 0)) && (
                        <div className="flex flex-wrap gap-1.5">
                          {loc.factions?.map((fac, fIdx) => (
                            <span
                              key={`fac_${fIdx}`}
                              className="ui-tag h-auto min-h-5 py-0.5 whitespace-normal leading-snug"
                            >
                              势力: {fac}
                            </span>
                          ))}
                          {loc.rules?.map((rule, rIdx) => (
                            <span
                              key={`rule_${rIdx}`}
                              className="ui-tag ui-tag--warning h-auto min-h-5 py-0.5 whitespace-normal leading-snug"
                            >
                              规则：{rule}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* 生图锚点 Prompt */}
                      {loc.visualAnchorPrompt && (
                        <div className="p-2.5 bg-[var(--surface)] rounded-md space-y-1.5">
                          <div className="flex justify-between items-center">
                            <div className="ui-eyebrow flex items-center gap-1">
                              
                              <span>外观描述</span>
                            </div>
                            <button
                              onClick={() => handleCopy(loc.id, loc.visualAnchorPrompt!)}
                              className="text-[11px] text-[var(--label-tertiary)] hover:text-[var(--label)] font-medium flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === loc.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[var(--success-ink)]" />
                                  <span className="text-[var(--success-ink)]">已复制</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>复制</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="font-mono text-[11px] text-[var(--label-secondary)] break-words leading-relaxed max-h-12 overflow-y-auto">
                            {loc.visualAnchorPrompt}
                          </div>
                        </div>
                      )}

                      {/* 底部就近操作栏 (Proximity Actions) */}
                      <div className="flex items-center justify-between pt-1 text-[12px]">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="link"
                            className="text-[12px] gap-1"
                            onClick={() => openEditLocationModal(loc)}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>编辑地点</span>
                          </Button>
                          {inSeries && (
                            <button
                              onClick={() => toggleLocationScope(loc.id)}
                              title={loc.scope === 'series' ? '系列里的其他书将看不到它' : '系列里的其他书也能用它'}
                              className="text-[var(--label-tertiary)] hover:text-[var(--label)] transition cursor-pointer"
                            >
                              {loc.scope === 'series' ? '改为仅本书' : '与系列共享'}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {activeNode && !isCurrentChapterLocation && (
                            <Button
                              variant="link"
                              className="text-[12px] gap-1"
                              onClick={() => handleSetLocationToChapter(loc.name)}
                              title="设为这一章的场景地点"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>设为本章</span>
                            </Button>
                          )}
                          <button
                            onClick={() => insertTextToEditor(`【场景：${loc.name}】`)}
                            title="插入到光标处"
                            className="text-[var(--label-secondary)] hover:text-[var(--label)] font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <ArrowDownToLine className="w-3 h-3" />
                            <span>插入</span>
                          </button>
                          {deletingLocationId === loc.id ? (
                            <span className="flex items-center gap-1">
                              <span className="text-[var(--danger-ink)] font-medium">删除？</span>
                              <button
                                onClick={() => handleDeleteLocationWithConfirm(loc.id)}
                                className="text-[var(--danger-ink)] font-semibold hover:underline cursor-pointer"
                              >
                                删除
                              </button>
                              <button
                                onClick={() => setDeletingLocationId(null)}
                                className="text-[var(--label-tertiary)] hover:underline cursor-pointer"
                              >
                                取消
                              </button>
                            </span>
                          ) : (
                            <IconButton
                              label="删除这个地点"
                              size="sm"
                              tone="danger"
                              className="w-6 h-6 [&>svg]:w-3.5 [&>svg]:h-3.5"
                              onClick={() => handleDeleteLocationWithConfirm(loc.id)}
                            >
                              <Trash2 />
                            </IconButton>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

              {locations.length === 0 && (
                <div className="material-empty"><MapPin aria-hidden="true" /><p>还没有地点</p><span>写一句想法，比如一座城、一间屋子，AI 帮你起草。</span></div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'entries' && (
        currentProject ? (
          <LoreEntriesTab projectId={currentProject.id} />
        ) : (
          <p className="text-[12px] leading-relaxed text-[var(--label-tertiary)] px-6 py-10 text-center">先打开一本书，再记势力、物品和术语。</p>
        )
      )}

      {activeTab === 'audit' && (
        <div className="flex-1 overflow-y-auto p-4">
          {currentProject && <MemoryBackfillCard projectId={currentProject.id} />}
          {currentProject ? (
            <ChapterReviewList />
          ) : (
            <p className="text-[12px] leading-relaxed text-[var(--label-tertiary)] px-6 py-10 text-center">先打开一本书，再看这一章的核对清单。</p>
          )}
        </div>
      )}
    </aside>
  );
};

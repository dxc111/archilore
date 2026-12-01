// ============================================================================
// Archilore — 大纲树侧边栏组件 (Outline Sidebar - Lucide + Motion 升级版)
// 支持多级卷章折叠、即时搜索过滤、卷下新增章节与精密矢量图标
// ============================================================================

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Sparkles,
  PanelLeftClose,
  Search,
  X,
  Folder,
  FileText,
  Plus,
  Trash2,
  Network,
  BookOpen,
  Globe,
  PenTool,
  Pencil,
  Layers,
  AlertTriangle,
  MoreHorizontal,
  Settings,
  Upload,
  Download,
  Users,
  MapPin,
  ScrollText,
  BookMarked,
  Type,
  LayoutGrid,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/project.store';
import { usePlanStore } from '../../stores/plan.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { useThreadStore } from '../../stores/thread.store';
import { usePacingStore } from '../../stores/pacing.store';
import { useUIStore } from '../../stores/ui.store';
import { Tooltip } from '../common/Tooltip';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { ChapterTitleModal } from '../editor/ChapterTitleModal';
import type { OutlineNode, RollingSummary } from '@shared/types/index.js';
import { subtreeWordCount } from '@shared/outline-words';
import { Button, Dialog, IconButton } from '../ui';
import { showError } from '../../stores/toast.store';

export const OutlineSidebar: React.FC = () => {
  const {
    currentProject,
    projects,
    openProject,
    setIsBrandingModalOpen,
    setIsExportModalOpen,
  } = useProjectStore();
  const {
    roots,
    activeNodeId,
    activeNode,
    setActiveNodeId,
    createNode,
    updateNode,
    deleteNode,
    moveNode,
    changeNodeLevel,
    moveToVolume,
    reorderNode,
  } = useOutlineStore();
  const {
    toggleLeftSidebar,
    setIsGraphModalOpen,
    setIsManuscriptSearchOpen,
    setIsOutlineBoardOpen,
    openWritingStylePanel,
    openAgentWithTab,
    agentActiveTab,
    isRightSidebarOpen,
  } = useUIStore();
  const { getSeries, openSeriesModal } = useSeriesStore();
  const centerView = usePlanStore((s) => s.centerView);
  const setCenterView = usePlanStore((s) => s.setCenterView);
  const currentSeries = getSeries(currentProject?.seriesId);

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const projectDropdownRef = useRef<HTMLDivElement>(null);
  const projectTriggerRef = useRef<HTMLButtonElement>(null);

  // 点击外部或按 Escape 关闭作品切换下拉菜单 (修复 backdrop-filter 遮挡失效问题)
  useEffect(() => {
    if (!isProjectDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (projectDropdownRef.current && !projectDropdownRef.current.contains(e.target as Node)) {
        setIsProjectDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsProjectDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isProjectDropdownOpen]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedVolumes, setExpandedVolumes] = useState<Record<string, boolean>>({});
  const [isAddingNode, setIsAddingNode] = useState(false);
  const [newNodeTitle, setNewNodeTitle] = useState('');
  const [newNodeParentId, setNewNodeParentId] = useState<string | null>(null);
  const [newNodeLevel, setNewNodeLevel] = useState<'volume' | 'chapter'>('chapter');

  // 行内标题编辑与章节智能起名弹窗状态
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [chapterTitleModalNode, setChapterTitleModalNode] = useState<{
    id: string;
    title: string;
    volumeTitle?: string;
  } | null>(null);

  // 层级与归属调整弹窗激活节点 (全屏防遮挡)
  const [hierarchyModalNode, setHierarchyModalNode] = useState<{
    node: OutlineNode;
    isVolume: boolean;
  } | null>(null);

  // 分卷前情摘要查看与作者覆盖编辑弹窗
  const [volumeSummaryNode, setVolumeSummaryNode] = useState<OutlineNode | null>(null);
  const [volumeSummaryRow, setVolumeSummaryRow] = useState<RollingSummary | null>(null);
  const [volumeSummaryDraft, setVolumeSummaryDraft] = useState('');
  const [savingVolumeSummary, setSavingVolumeSummary] = useState(false);

  // 大纲拖拽重排状态
  const [draggedNode, setDraggedNode] = useState<{ id: string; isVolume: boolean } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    targetId: string;
    parentId: string | null;
    index: number;
    position: 'before' | 'inside' | 'after';
  } | null>(null);

  const openVolumeSummary = async (node: OutlineNode) => {
    if (!currentProject) return;
    setVolumeSummaryNode(node);
    setVolumeSummaryRow(null);
    setVolumeSummaryDraft('');
    try {
      const list = await window.api.memory.listSummaries(currentProject.id);
      const match = list.find((s) => s.nodeId === node.id) ?? null;
      setVolumeSummaryRow(match);
      setVolumeSummaryDraft(match?.summary ?? '');
    } catch (err) {
      showError('读取分卷摘要', err);
    }
  };

  const handleSaveVolumeSummary = async () => {
    if (!currentProject || !volumeSummaryNode || !volumeSummaryDraft.trim()) return;
    setSavingVolumeSummary(true);
    try {
      await window.api.memory.saveAuthorSummary(
        currentProject.id,
        volumeSummaryNode.id,
        volumeSummaryDraft.trim()
      );
      toast.success('本卷前情摘要已保存');
      setVolumeSummaryNode(null);
    } catch (err) {
      showError('保存分卷摘要', err);
    } finally {
      setSavingVolumeSummary(false);
    }
  };

  const handleDropReorder = async (
    targetParentId: string | null,
    targetIndex: number
  ) => {
    if (!currentProject || !draggedNode) return;
    const { id } = draggedNode;
    setDraggedNode(null);
    setDropTarget(null);
    try {
      await reorderNode(id, targetParentId, targetIndex, currentProject.id);
    } catch (err) {
      showError('调整章节顺序', err);
    }
  };

  // 就近删除确认目标状态（彻底杜绝跨屏大范围鼠标移动与 Toast 倒计时误触）
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{
    id: string;
    title: string;
    isVolume: boolean;
    childCount?: number;
    coords?: { x: number; y: number };
  } | null>(null);
  const [projectTrashTarget, setProjectTrashTarget] = useState<{
    id: string;
    name: string;
    x: number;
    y: number;
  } | null>(null);

  // 原生感右键上下文菜单（光标就近呼出操作，无需精准悬浮寻找 12px 微小图标）
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: OutlineNode;
    isVolume: boolean;
  } | null>(null);

  const handleStartInlineRename = (nodeId: string, currentTitle: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingNodeId(nodeId);
    setEditingTitle(currentTitle);
  };

  const handleSaveInlineRename = async (nodeId: string) => {
    if (!editingTitle.trim() || !currentProject) {
      setEditingNodeId(null);
      return;
    }
    try {
      await updateNode(nodeId, { title: editingTitle.trim(), projectId: currentProject.id });
      toast.success(`已改名为「${editingTitle.trim()}」`);
    } catch (err) {
      showError('改名', err);
    } finally {
      setEditingNodeId(null);
    }
  };

  // 卷折叠切换
  const toggleVolume = (volumeId: string) => {
    setExpandedVolumes((prev) => ({
      ...prev,
      [volumeId]: prev[volumeId] === undefined ? false : !prev[volumeId],
    }));
  };

  const handleOpenAdd = (parentId: string | null = null, level: 'volume' | 'chapter' = 'chapter') => {
    setNewNodeParentId(parentId);
    setNewNodeLevel(level);
    setNewNodeTitle('');
    setIsAddingNode(true);
  };

  // 智能选取目标分卷快捷新增章节
  const handleAddChapterQuick = () => {
    if (activeNode?.level === 'volume') {
      handleOpenAdd(activeNode.id, 'chapter');
      return;
    }
    if (activeNode?.parentId) {
      handleOpenAdd(activeNode.parentId, 'chapter');
      return;
    }
    const firstVol = roots.find((r) => r.level === 'volume');
    handleOpenAdd(firstVol ? firstVol.id : null, 'chapter');
  };

  const handleCreateConfirm = async () => {
    if (!currentProject || !newNodeTitle.trim()) return;
    await createNode(currentProject.id, newNodeTitle.trim(), newNodeParentId, newNodeLevel);
    setNewNodeTitle('');
    setIsAddingNode(false);
  };

  // 全书字数计算
  const totalWords = useMemo(() => {
    const calcWords = (nodes: OutlineNode[]): number => {
      return nodes.reduce((sum, n) => {
        const childrenWords = n.children ? calcWords(n.children) : 0;
        return sum + (n.wordCount || 0) + childrenWords;
      }, 0);
    };
    return calcWords(roots);
  }, [roots]);

  // 搜索过滤节点
  const filterNodes = (nodes: OutlineNode[]): OutlineNode[] => {
    if (!searchQuery.trim()) return nodes;
    const q = searchQuery.toLowerCase();
    return nodes.filter((n) => {
      const matchSelf = n.title.toLowerCase().includes(q);
      const matchChildren = n.children && n.children.some((c) => c.title.toLowerCase().includes(q));
      return matchSelf || matchChildren;
    });
  };

  const filteredRoots = useMemo(() => filterNodes(roots), [roots, searchQuery]);

  const outlineSize = useMemo(() => {
    const walk = (nodes: OutlineNode[]): number =>
      nodes.reduce((sum, node) => sum + 1 + walk(node.children ?? []), 0);
    return walk(roots);
  }, [roots]);

  const activateOnKey = (nodeId: string) => (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    setActiveNodeId(nodeId);
  };

  return (
    <aside className="sidebar w-full h-full flex flex-col select-none shrink-0">
      {/* 顶栏：macOS 避让红绿灯按钮 (pt-10) + 筑界 Archilore 品牌标识 + 作品空间切换胶囊 */}
      <div className="pt-10 pb-2 px-3 relative z-30">
        {/* 顶部交通灯避让与窗口拖拽安全区 */}
        <div data-tauri-drag-region className="absolute top-0 left-0 right-0 h-8 app-drag-region pointer-events-auto" />
        {/* 第一层：筑界品牌标识 + 全局工具操作 */}
        <div className="relative flex items-center justify-between gap-1 mb-4">
          <button
            type="button"
            onClick={() => useProjectStore.setState({ currentProject: null })}
            className="app-no-drag inline-flex items-center gap-2 select-none text-left cursor-pointer text-[13px] text-[var(--label-secondary)] hover:text-[var(--label)] rounded-md"
            title="回到书架"
          >
            <BookOpen size={16} />我的书架
          </button>

          <div className="flex items-center gap-0.5 app-no-drag shrink-0">
            {currentProject && (
              <>
                <Tooltip content="全书查找与替换" shortcut="⌘+Shift+F" side="bottom">
                  <button
                    onClick={() => setIsManuscriptSearchOpen(true)}
                    className="p-1.5 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded-md transition cursor-pointer"
                    aria-label="全书查找与替换"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </Tooltip>
                <Tooltip content="细纲总览" side="bottom">
                  <button
                    onClick={() => setIsOutlineBoardOpen(true)}
                    className="p-1.5 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded-md transition cursor-pointer"
                    aria-label="细纲总览"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </Tooltip>
                <Tooltip content="人物关系图" side="bottom">
                  <button
                    onClick={() => setIsGraphModalOpen(true)}
                    className="p-1.5 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded-md transition cursor-pointer"
                    aria-label="人物关系图"
                  >
                    <Network className="w-3.5 h-3.5" />
                  </button>
                </Tooltip>
              </>
            )}
            <Tooltip content="收起大纲侧栏" shortcut="⌘+Shift+L" side="bottom">
              <button
                onClick={toggleLeftSidebar}
                className="p-1.5 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded-md transition cursor-pointer"
                aria-label="收起大纲侧栏"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* 第二层：作品切换（书名下注明所属系列） */}
        <div ref={projectDropdownRef} className="relative app-no-drag">
          <div className="flex flex-col">
            <button
              ref={projectTriggerRef}
              type="button"
              onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
              className="w-full min-w-0 flex items-center gap-1.5 px-1 py-1.5 rounded-md hover:bg-black/[0.04] group text-left cursor-pointer"
              aria-expanded={isProjectDropdownOpen}
              aria-haspopup="listbox"
            >
              <span className="min-w-0 truncate font-display text-[18px] leading-7 font-semibold tracking-[0.03em] text-[var(--label)]">
                {currentProject ? currentProject.name : '我的作品'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-[var(--label-tertiary)] transition-transform ${
                  isProjectDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {currentSeries && (
              <p className="px-1 pb-0.5 text-[11px] text-[var(--label-tertiary)] truncate">
                系列《{currentSeries.name}》
              </p>
            )}
          </div>

          {/* 项目切换与管理下拉浮窗 */}
          <AnimatePresence>
            {isProjectDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.12 }}
                className="menu-panel absolute left-0 right-0 top-full mt-1 z-50 p-1.5 space-y-1"
              >
                {/* 这本书的系列归属与文风 */}
                {currentProject && (
                <div className="px-2 py-1.5 rounded-lg bg-[var(--fill-quaternary)] border border-[var(--separator)] flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-1.5 truncate min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: currentSeries?.color || 'var(--accent)' }}
                    />
                    {currentSeries ? (
                      <>
                        <span className="text-[var(--label-tertiary)] text-[11px]">系列</span>
                        <span className="font-semibold text-[var(--label)] truncate">
                          {currentSeries.name}
                        </span>
                      </>
                    ) : (
                      <span className="text-[var(--label-tertiary)] text-[11px]">单本书</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-1 text-[11px] font-medium">
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        openWritingStylePanel();
                      }}
                      className="text-accent-ink hover:underline cursor-pointer"
                      title={currentSeries ? '调整系列文风和这本书的人称' : '调整这本书的文风和人称'}
                    >
                      文风
                    </button>
                    <span className="text-[var(--label-tertiary)]">·</span>
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        openSeriesModal(currentSeries?.id ?? null);
                      }}
                      className="text-[var(--label-tertiary)] hover:text-[var(--label)] hover:underline cursor-pointer"
                    >
                      {currentSeries ? '管理系列' : '加入系列'}
                    </button>
                  </div>
                </div>
                )}

                <div className="section-label px-2.5 pt-1 pb-0.5 flex items-center justify-between">
                  <span>作品</span>
                  <span className="font-normal tabular-nums">{projects.length} 部</span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-0.5 pr-0.5">
                  {projects.map((p) => {
                    const isSelected = currentProject?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`group flex items-center justify-between px-2 py-1.5 text-xs rounded-lg ${
                          isSelected
                            ? 'bg-[var(--fill-tertiary)] text-[var(--label)] font-medium'
                            : 'hover:bg-[var(--fill-tertiary)] text-[var(--label-secondary)]'
                        }`}
                      >
                        <button
                          onClick={() => {
                            openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id));
                            setIsProjectDropdownOpen(false);
                          }}
                          className="flex-1 text-left truncate flex items-center justify-between cursor-pointer mr-1"
                        >
                          <span className="truncate">{p.name}</span>
                          {isSelected && (
                            <span className="text-[11px] opacity-90 shrink-0 font-medium ml-1">当前</span>
                          )}
                        </button>
                        <Tooltip content="移入回收站" side="right">
                          <button
                            type="button"
                            aria-label={`将《${p.name}》移入回收站`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setProjectTrashTarget({ id: p.id, name: p.name, x: rect.left, y: rect.bottom + 6 });
                            }}
                            className="p-1 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer shrink-0 hover:bg-[var(--fill-tertiary)] text-[var(--label-tertiary)] hover:text-[var(--danger-ink)]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </Tooltip>
                      </div>
                    );
                  })}
                  {projects.length === 0 && (
                    <div className="text-xs text-[var(--label-tertiary)] px-2 py-3 text-center">暂无作品</div>
                  )}
                </div>

                <div className="menu-sep" />
                <div className="section-label px-2.5 pt-1 pb-0.5">新作</div>
                <div className="space-y-0.5">
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      useProjectStore.getState().startNewProject();
                    }}
                    className="menu-item"
                  >
                    <Plus />
                    <span>开始新作品</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      useProjectStore.getState().setIsImportModalOpen(true);
                    }}
                    className="menu-item"
                  >
                    <Upload className="w-3.5 h-3.5 text-accent" />
                    <span>导入书稿</span>
                  </button>
                </div>
                <div className="menu-sep" />
                <div className="section-label px-2.5 pt-1 pb-0.5">管理</div>
                <div className="space-y-0.5">
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      useProjectStore.getState().setIsRecycleBinModalOpen(true);
                    }}
                    className="menu-item"
                  >
                    <Trash2 />
                    <span>打开作品回收站</span>
                  </button>
                  {currentProject && (
                    <button
                      onClick={() => {
                        projectTriggerRef.current?.focus();
                        setIsProjectDropdownOpen(false);
                        setIsExportModalOpen(true);
                      }}
                      className="menu-item"
                    >
                      <Download />
                      <span>导出书稿</span>
                    </button>
                  )}
                  {currentProject && (
                    <button
                      onClick={() => {
                        projectTriggerRef.current?.focus();
                        setIsProjectDropdownOpen(false);
                        setIsBrandingModalOpen(true);
                      }}
                      className="menu-item"
                    >
                      <Settings />
                      <span>作品信息</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {!currentProject ? (
        /* 无当前项目时：呈现清晰的作品导航 */
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          <div className="text-[11px] font-semibold text-[var(--label-tertiary)] px-2 py-1.5 flex items-center justify-between">
            <span>我的作品 ({projects.length})</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => useProjectStore.getState().setIsImportModalOpen(true)}
                className="text-[var(--label-tertiary)] hover:text-accent-ink normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
                title="导入书稿"
              >
                <Upload className="w-3 h-3" />
                <span>导入</span>
              </button>
              <button
                onClick={() => useProjectStore.getState().setIsRecycleBinModalOpen(true)}
                className="text-[var(--label-tertiary)] hover:text-[var(--danger-ink)] normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
                title="打开回收站"
              >
                <Trash2 className="w-3 h-3" />
                <span>回收站</span>
              </button>
              <button
                onClick={() => useProjectStore.getState().startNewProject()}
                className="text-accent-ink hover:underline normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>新建</span>
              </button>
            </div>
          </div>
          {projects.map((p) => (
            <div
              key={p.id}
              className="p-3 rounded-lg bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)] cursor-pointer transition flex items-center justify-between group"
            >
              <div
                onClick={() => openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id))}
                className="truncate mr-2 flex-1"
              >
                <div className="font-semibold text-xs text-[var(--label)] truncate group-hover:text-accent-ink">
                  {p.name}
                </div>
                <div className="text-[11px] text-[var(--label-tertiary)] truncate mt-0.5">
                  {p.template === 'screenplay'
                    ? '影视剧本'
                    : p.template === 'short-story'
                    ? '短篇故事'
                    : '长篇小说'}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label={`将《${p.name}》移入回收站`}
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setProjectTrashTarget({ id: p.id, name: p.name, x: rect.left, y: rect.bottom + 6 });
                  }}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--fill-tertiary)] text-[var(--label-tertiary)] hover:text-[var(--danger-ink)] transition-opacity cursor-pointer"
                  title="移入回收站"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                <ChevronRight
                  onClick={() => openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id))}
                  className="w-3.5 h-3.5 text-[var(--label-tertiary)] opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </div>
            </div>
          ))}
          {projects.length === 0 && (
            <div className="p-8 text-center text-xs text-[var(--label-tertiary)] space-y-2">
              <BookOpen className="w-8 h-8 mx-auto text-[var(--label-tertiary)]" />
              <p className="font-medium text-[var(--label-secondary)]">暂无作品</p>
              <p className="text-[11px]">可以在右侧开始一部新作品</p>
            </div>
          )}
        </div>
      ) : (
        <>
          {(outlineSize > 8 || searchQuery) && (
            <div className="px-2 pt-1">
              <div className="sidebar-search">
                <Search className="sidebar-search-icon" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="找一章"
                  aria-label="找一章"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="清除"
                    className="sidebar-search-clear"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pl-5 pr-3 pt-4 pb-1.5">
            <div className="flex items-center gap-2">
              <span className="section-label">章节目录</span>
              <button
                type="button"
                onClick={() => setCenterView(centerView === 'plan' ? 'editor' : 'plan')}
                className="h-5 px-1.5 rounded text-[11px] text-[var(--label-secondary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] cursor-pointer"
              >
                {centerView === 'plan' ? '回正文' : '大纲页'}
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleAddChapterQuick}
                className="inline-flex items-center gap-1 h-6 px-1.5 rounded-md text-[12px] text-[var(--label-secondary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />新章节
              </button>
              <button
                type="button"
                onClick={() => handleOpenAdd(null, 'volume')}
                className="h-6 px-1.5 rounded-md text-[12px] text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] cursor-pointer"
              >
                新分卷
              </button>
            </div>
          </div>

          {/* 节点新增内嵌表单 */}
          <AnimatePresence>
            {isAddingNode && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="ui-card mx-2.5 my-2 space-y-3 overflow-hidden !p-3"
              >
                <div className="flex items-center justify-between">
                  <div className="segmented" role="radiogroup" aria-label="新建类型">
                    <button
                      type="button"
                      onClick={() => {
                        setNewNodeLevel('chapter');
                        if (!newNodeParentId) {
                          const firstVol = roots.find((r) => r.level === 'volume');
                          if (firstVol) setNewNodeParentId(firstVol.id);
                        }
                      }}
                      role="radio"
                      aria-checked={newNodeLevel === 'chapter'}
                      className={`segmented-item text-[12px] px-2.5 ${newNodeLevel === 'chapter' ? 'is-on' : ''}`}
                    >
                      章节
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewNodeLevel('volume');
                        setNewNodeParentId(null);
                      }}
                      role="radio"
                      aria-checked={newNodeLevel === 'volume'}
                      className={`segmented-item text-[12px] px-2.5 ${newNodeLevel === 'volume' ? 'is-on' : ''}`}
                    >
                      分卷
                    </button>
                  </div>
                  <IconButton size="sm" label="取消新建" onClick={() => setIsAddingNode(false)}>
                    <X />
                  </IconButton>
                </div>

                {newNodeLevel === 'chapter' && roots.some((r) => r.level === 'volume') && (
                  <div className="ui-field !gap-1.5">
                    <label htmlFor="new-node-parent" className="ui-hint">所属分卷</label>
                    <select
                      id="new-node-parent"
                      value={newNodeParentId || ''}
                      onChange={(e) => setNewNodeParentId(e.target.value || null)}
                      className="ui-select ui-select--sm"
                    >
                      <option value="">不放进分卷</option>
                      {roots
                        .filter((r) => r.level === 'volume')
                        .map((vol) => (
                          <option key={vol.id} value={vol.id}>
                            {vol.title}
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    autoFocus
                    placeholder={newNodeLevel === 'volume' ? '例如：第一卷 潮声' : '例如：第一章 来信'}
                    value={newNodeTitle}
                    onChange={(e) => setNewNodeTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateConfirm();
                      if (e.key === 'Escape') setIsAddingNode(false);
                    }}
                    aria-label={newNodeLevel === 'volume' ? '分卷名称' : '章节名称'}
                    className="ui-input ui-input--sm"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setIsAddingNode(false)}>取消</Button>
                  <Button size="sm" variant="primary" onClick={handleCreateConfirm} disabled={!newNodeTitle.trim()}>确定创建</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 树形节点主列表 */}
          <div className="flex-1 overflow-y-auto px-2.5 py-1">
            {filteredRoots.length === 0 ? (
              <div className="px-3 py-8 text-center space-y-3">
                <p className="text-[13px] text-[var(--label-tertiary)]">
                  {searchQuery ? '没有这一章' : '还没有章节'}
                </p>
                {!searchQuery && (
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAdd(null, currentProject?.template === 'short-story' ? 'chapter' : 'volume')}
                      className="text-[13px] text-[var(--label)] hover:text-[var(--label)] cursor-pointer"
                    >
                      {currentProject?.template === 'short-story' ? '添加第一章' : '添加第一卷'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
          filteredRoots.map((node, rootIndex) => {
            const isVolume = node.level === 'volume';
            const isExpanded = expandedVolumes[node.id] !== false; // 默认展开
            const isActive = activeNodeId === node.id;
            const rootDropClass =
              dropTarget?.targetId === node.id
                ? dropTarget.position === 'before'
                  ? 'border-t-2 border-accent'
                  : dropTarget.position === 'inside'
                  ? 'ring-1 ring-accent bg-[var(--accent-soft)]'
                  : 'border-b-2 border-accent'
                : '';

            return (
              <div key={node.id} className="space-y-0.5">
                {/* 节点行 */}
                <div
                  draggable={!searchQuery && editingNodeId !== node.id}
                  onDragStart={(e) => {
                    setDraggedNode({ id: node.id, isVolume });
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', node.id);
                  }}
                  onDragEnd={() => {
                    setDraggedNode(null);
                    setDropTarget(null);
                  }}
                  onDragOver={(e) => {
                    if (!draggedNode || draggedNode.id === node.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    const rect = e.currentTarget.getBoundingClientRect();
                    const relY = (e.clientY - rect.top) / Math.max(rect.height, 1);
                    if (isVolume && !draggedNode.isVolume && relY > 0.25 && relY < 0.75) {
                      setDropTarget({
                        targetId: node.id,
                        parentId: node.id,
                        index: node.children?.length ?? 0,
                        position: 'inside',
                      });
                    } else if (relY < 0.5) {
                      setDropTarget({
                        targetId: node.id,
                        parentId: null,
                        index: rootIndex,
                        position: 'before',
                      });
                    } else {
                      setDropTarget({
                        targetId: node.id,
                        parentId: null,
                        index: rootIndex + 1,
                        position: 'after',
                      });
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!dropTarget || dropTarget.targetId !== node.id) return;
                    void handleDropReorder(dropTarget.parentId, dropTarget.index);
                  }}
                  onClick={() => setActiveNodeId(node.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveNodeId(node.id);
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      node,
                      isVolume,
                    });
                  }}
                  role="button"
                  tabIndex={0}
                  aria-current={isActive ? 'true' : undefined}
                  onKeyDown={activateOnKey(node.id)}
                  className={`source-row group${isActive ? ' is-selected' : ''}${isVolume ? ' is-volume' : ''} ${rootDropClass}`}
                >
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    {isVolume && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleVolume(node.id);
                        }}
                        type="button"
                        aria-label={isExpanded ? '收起这一卷' : '展开这一卷'}
                        className="source-chevron p-0.5 -ml-0.5 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    {editingNodeId === node.id ? (
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onBlur={() => handleSaveInlineRename(node.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveInlineRename(node.id);
                          if (e.key === 'Escape') setEditingNodeId(null);
                        }}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                        className="ui-input ui-input--sm !min-h-[24px] !py-0.5"
                      />
                    ) : (
                      <span
                        className="truncate"
                        onDoubleClick={(e) => handleStartInlineRename(node.id, node.title, e)}
                        title="双击改名"
                      >
                        {node.title}
                      </span>
                    )}
                  </div>

                  <div className="source-trail">
                    {(() => {
                      const displayWords = isVolume ? subtreeWordCount(node) : (node.wordCount || 0);
                      return displayWords > 0 ? (
                        <span className="source-meta text-[11px] tabular-nums">
                          {displayWords}字
                        </span>
                      ) : null;
                    })()}

                    {currentProject && (
                      <div className="source-actions">
                        {isVolume && (
                          <Tooltip content="在此卷下新增章节" side="top">
                            <button
                              type="button"
                              aria-label="在此卷下新增章节"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenAdd(node.id, 'chapter');
                              }}
                              className="source-action p-1 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </Tooltip>
                        )}
                        {!isVolume && (
                          <Tooltip content="拟定标题" side="top">
                            <button
                              type="button"
                              aria-label="拟定标题"
                              onClick={(e) => {
                                e.stopPropagation();
                                setChapterTitleModalNode({
                                  id: node.id,
                                  title: node.title,
                                });
                              }}
                              className="source-action p-1 text-[var(--label-tertiary)] hover:text-accent hover:bg-[var(--fill-tertiary)] rounded cursor-pointer"
                            >
                              <Type className="w-3 h-3" />
                            </button>
                          </Tooltip>
                        )}
                        <Tooltip content="更多操作" side="left">
                          <button
                            type="button"
                            aria-label="更多操作"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                              setContextMenu({
                                x: Math.min(rect.right, window.innerWidth - 200),
                                y: rect.bottom + 4,
                                node,
                                isVolume,
                              });
                            }}
                            className="source-action p-1 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded transition cursor-pointer"
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                </div>

                {/* 卷下的子章节列表 */}
                {isVolume && isExpanded && node.children && node.children.length > 0 && (
                  <div className="pl-4 pr-0.5">
                    {node.children.map((child, childIndex) => {
                      const isChildActive = activeNodeId === child.id;
                      const childDropClass =
                        dropTarget?.targetId === child.id
                          ? dropTarget.position === 'before'
                            ? 'border-t-2 border-accent'
                            : 'border-b-2 border-accent'
                          : '';
                      return (
                        <div
                          key={child.id}
                          draggable={!searchQuery && editingNodeId !== child.id}
                          onDragStart={(e) => {
                            setDraggedNode({ id: child.id, isVolume: false });
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', child.id);
                          }}
                          onDragEnd={() => {
                            setDraggedNode(null);
                            setDropTarget(null);
                          }}
                          onDragOver={(e) => {
                            if (!draggedNode || draggedNode.id === child.id || draggedNode.isVolume) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            const rect = e.currentTarget.getBoundingClientRect();
                            const before = e.clientY - rect.top < rect.height / 2;
                            setDropTarget({
                              targetId: child.id,
                              parentId: node.id,
                              index: before ? childIndex : childIndex + 1,
                              position: before ? 'before' : 'after',
                            });
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!dropTarget || dropTarget.targetId !== child.id) return;
                            void handleDropReorder(dropTarget.parentId, dropTarget.index);
                          }}
                          onClick={() => setActiveNodeId(child.id)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setActiveNodeId(child.id);
                            setContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              node: child,
                              isVolume: false,
                            });
                          }}
                          role="button"
                          tabIndex={0}
                          aria-current={isChildActive ? 'true' : undefined}
                          onKeyDown={activateOnKey(child.id)}
                          className={`source-row group${isChildActive ? ' is-selected' : ''} ${childDropClass}`}
                        >
                          <div className="flex items-center gap-1 min-w-0 flex-1">
                            {editingNodeId === child.id ? (
                              <input
                                type="text"
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                onBlur={() => handleSaveInlineRename(child.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveInlineRename(child.id);
                                  if (e.key === 'Escape') setEditingNodeId(null);
                                }}
                                autoFocus
                                onClick={(e) => e.stopPropagation()}
                                className="ui-input ui-input--sm !min-h-[24px] !py-0.5"
                              />
                            ) : (
                              <span
                                className="truncate"
                                onDoubleClick={(e) => handleStartInlineRename(child.id, child.title, e)}
                                title="双击改名"
                              >
                                {child.title}
                              </span>
                            )}
                          </div>

                          <div className="source-trail">
                            {child.wordCount > 0 && (
                              <span className="source-meta text-[11px] tabular-nums">
                                {child.wordCount}字
                              </span>
                            )}

                            {currentProject && (
                              <div className="source-actions">
                                <Tooltip content="拟定标题" side="top">
                                  <button
                                    type="button"
                                    aria-label="拟定标题"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setChapterTitleModalNode({
                                        id: child.id,
                                        title: child.title,
                                        volumeTitle: node.title,
                                      });
                                    }}
                                    className="source-action p-1 text-[var(--label-tertiary)] hover:text-accent hover:bg-[var(--fill-tertiary)] rounded transition cursor-pointer"
                                  >
                                    <Type className="w-3 h-3" />
                                  </button>
                                </Tooltip>
                                <Tooltip content="更多操作" side="left">
                                  <button
                                    type="button"
                                    aria-label="更多操作"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                                      setContextMenu({
                                        x: Math.min(rect.right, window.innerWidth - 200),
                                        y: rect.bottom + 4,
                                        node: child,
                                        isVolume: false,
                                      });
                                    }}
                                    className="source-action p-1 text-[var(--label-tertiary)] hover:text-[var(--label)] hover:bg-[var(--fill-tertiary)] rounded transition cursor-pointer"
                                  >
                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                  </button>
                                </Tooltip>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
        </>
      )}

      {currentProject && <nav className="story-materials shrink-0" aria-label="故事资料">
        <h2>故事资料</h2>
        {([
          { id: 'characters', name: '人物', icon: Users, color: 'var(--character-ink)' },
          { id: 'locations', name: '地点', icon: MapPin, color: 'var(--world-ink)' },
          { id: 'axioms', name: '世界设定', icon: ScrollText, color: 'var(--story-ink)' },
          { id: 'entries', name: '设定条目', icon: BookMarked, color: 'var(--accent-ink)' },
        ] as const).map((item) => <button key={item.id} type="button"
          className={`story-material ${isRightSidebarOpen && agentActiveTab === item.id ? 'is-active' : ''}`}
          aria-pressed={isRightSidebarOpen && agentActiveTab === item.id}
          onClick={() => openAgentWithTab(item.id)}>
          <item.icon size={16} style={{ color: item.color }} /><span>{item.name}</span><span>整理</span>
        </button>)}
      </nav>}

      <div className="mx-2.5 mb-1 px-2.5 py-2.5 flex items-center justify-between gap-3 text-[11px] border-t border-[var(--separator)] text-[var(--label-tertiary)]">
        <span className="tabular-nums">
          {currentProject ? `${totalWords.toLocaleString()} 字` : `${projects.length} 部`}
        </span>
        {currentProject && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                useThreadStore.getState().loadHooks(currentProject.id);
                useThreadStore.getState().setIsKanbanOpen(true);
              }}
              className="hover:text-[var(--label)] cursor-pointer"
            >
              线索
            </button>
            <button
              type="button"
              onClick={() => {
                usePacingStore.getState().analyzeProject(currentProject.id);
                usePacingStore.getState().setIsPacingModalOpen(true);
              }}
              className="hover:text-[var(--label)] cursor-pointer"
            >
              节奏
            </button>
          </div>
        )}
      </div>

      {/* 章节起名与标题微调弹窗 */}
      {chapterTitleModalNode && (
        <ChapterTitleModal
          isOpen={true}
          onClose={() => setChapterTitleModalNode(null)}
          nodeId={chapterTitleModalNode.id}
          currentTitle={chapterTitleModalNode.title}
          volumeTitle={chapterTitleModalNode.volumeTitle}
        />
      )}

      {/* 桌面原生感右键/更多操作上下文菜单（在光标/按钮点击处就近弹出） */}
      {contextMenu && (
        <>
          <div
            className="fixed inset-0 z-50 bg-transparent"
            onClick={() => setContextMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu(null);
            }}
          />
          <div
            style={{
              position: 'fixed',
              top: Math.min(contextMenu.y, window.innerHeight - 300),
              left: Math.min(contextMenu.x, window.innerWidth - 200),
            }}
            className="menu-panel z-50 w-52 p-1 text-[13px] space-y-0.5 select-none text-left"
          >
            {/* 重命名 */}
            <button
              onClick={() => {
                handleStartInlineRename(contextMenu.node.id, contextMenu.node.title);
                setContextMenu(null);
              }}
              className="menu-item"
            >
              <Pencil />
              <span>重命名标题</span>
            </button>

            {/* AI 起名（仅章节） */}
            {!contextMenu.isVolume && (
              <button
                onClick={() => {
                  setChapterTitleModalNode({
                    id: contextMenu.node.id,
                    title: contextMenu.node.title,
                  });
                  setContextMenu(null);
                }}
                className="menu-item"
              >
                <Type />
                <span>拟定标题</span>
              </button>
            )}

            {/* 分卷专属：在此卷下新增章节 & 前情摘要 */}
            {contextMenu.isVolume && (
              <>
                <button
                  onClick={() => {
                    handleOpenAdd(contextMenu.node.id, 'chapter');
                    setContextMenu(null);
                  }}
                  className="menu-item"
                >
                  <Plus />
                  <span>在此卷下新增章节</span>
                </button>
                <button
                  onClick={() => {
                    const target = contextMenu.node;
                    setContextMenu(null);
                    void openVolumeSummary(target);
                  }}
                  className="menu-item"
                >
                  <BookOpen />
                  <span>查看或编辑本卷摘要</span>
                </button>
              </>
            )}

            {/* 同级排序：上移 / 下移 */}
            {currentProject && (
              <>
                <button
                  onClick={() => {
                    moveNode(contextMenu.node.id, 'up', currentProject.id);
                    setContextMenu(null);
                  }}
                  className="menu-item"
                >
                  <ChevronUp />
                  <span>同级上移</span>
                </button>
                <button
                  onClick={() => {
                    moveNode(contextMenu.node.id, 'down', currentProject.id);
                    setContextMenu(null);
                  }}
                  className="menu-item"
                >
                  <ChevronDown />
                  <span>同级下移</span>
                </button>
              </>
            )}

            {/* 调整层级与归属 */}
            {currentProject && (
              <button
                onClick={() => {
                  setHierarchyModalNode({
                    node: contextMenu.node,
                    isVolume: contextMenu.isVolume,
                  });
                  setContextMenu(null);
                }}
                className="menu-item"
              >
                <Layers className="w-3.5 h-3.5 text-accent" />
                <span>调整层级…</span>
              </button>
            )}

            <div className="menu-sep" />

            {/* 移入回收站 */}
            <button
              onClick={() => {
                const targetNode = contextMenu.node;
                const isVol = contextMenu.isVolume;
                const coords = { x: contextMenu.x, y: contextMenu.y };
                setContextMenu(null);
                setDeleteConfirmTarget({
                  id: targetNode.id,
                  title: targetNode.title,
                  isVolume: isVol,
                  childCount: targetNode.children?.length || 0,
                  coords,
                });
              }}
              className="menu-item is-destructive"
            >
              <Trash2 className="w-3.5 h-3.5 text-[var(--danger-ink)]" />
              <span>移入回收站…</span>
            </button>
          </div>
        </>
      )}

      {/* 分卷前情摘要查看与作者覆盖编辑弹窗 */}
      <Dialog
        open={Boolean(volumeSummaryNode && currentProject)}
        onClose={() => !savingVolumeSummary && setVolumeSummaryNode(null)}
        size="md"
        title={volumeSummaryNode ? `分卷前情摘要 · ${volumeSummaryNode.title}` : '分卷前情摘要'}
        description="较早分卷在前情中会优先使用这里的摘要。作者手动保存后，自动汇总不会覆盖你的修改。"
        footer={
          <>
            <Button variant="ghost" onClick={() => setVolumeSummaryNode(null)} disabled={savingVolumeSummary}>
              取消
            </Button>
            <Button
              variant="primary"
              disabled={savingVolumeSummary || !volumeSummaryDraft.trim()}
              onClick={() => void handleSaveVolumeSummary()}
            >
              {savingVolumeSummary ? '正在保存…' : '保存分卷摘要'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-[12.5px]">
          {volumeSummaryRow && (
            <p className="text-[11.5px] text-[var(--label-tertiary)]">
              当前来源：{volumeSummaryRow.source === 'author' ? '作者已定稿' : '系统汇总'}
              {volumeSummaryRow.stale ? ' · 卷内章节已有新改动' : ''}
            </p>
          )}
          <label className="ui-field gap-1.5">
            <span className="text-[12px] font-medium text-[var(--label-secondary)]">分卷前情摘要</span>
            <textarea
              rows={5}
              value={volumeSummaryDraft}
              onChange={(e) => setVolumeSummaryDraft(e.target.value)}
              placeholder="写下本卷的核心转折、人物去向与留到下一卷的悬念…"
              className="ui-textarea text-[13px] leading-relaxed"
            />
          </label>
        </div>
      </Dialog>

      {/* 节点层级与所属分卷调整 */}
      <Dialog
        open={Boolean(hierarchyModalNode && currentProject)}
        onClose={() => setHierarchyModalNode(null)}
        size="sm"
        title="调整层级与归属"
        description={hierarchyModalNode ? `「${hierarchyModalNode.node.title}」· ${hierarchyModalNode.isVolume ? '分卷' : '章节'}` : undefined}
      >
        {hierarchyModalNode && currentProject && (
          <div className="space-y-2">
            {hierarchyModalNode.isVolume ? (
              <button
                type="button"
                onClick={() => {
                  changeNodeLevel(hierarchyModalNode.node.id, 'chapter', null, currentProject.id);
                  toast.success(`「${hierarchyModalNode.node.title}」已改为章节`);
                  setHierarchyModalNode(null);
                }}
                className="ui-choice"
              >
                <FileText />
                <span><strong>降为独立章节</strong><small>卷内的章节都会升到目录顶层，正文完好保留</small></span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    changeNodeLevel(hierarchyModalNode.node.id, 'volume', null, currentProject.id);
                    toast.success(`「${hierarchyModalNode.node.title}」已改为分卷`);
                    setHierarchyModalNode(null);
                  }}
                  className="ui-choice"
                >
                  <Folder />
                  <span><strong>升为分卷</strong><small>改为分卷后，可以把其他章节收进来</small></span>
                </button>

                {hierarchyModalNode.node.parentId && (
                  <button
                    type="button"
                    onClick={() => {
                      moveToVolume(hierarchyModalNode.node.id, null, currentProject.id);
                      toast.success(`「${hierarchyModalNode.node.title}」已移出分卷`);
                      setHierarchyModalNode(null);
                    }}
                    className="ui-choice"
                  >
                    <FileText />
                    <span><strong>移出当前分卷</strong><small>放到目录顶层，作为独立章节</small></span>
                  </button>
                )}

                {roots.filter((r) => r.level === 'volume' && r.id !== hierarchyModalNode.node.parentId).length > 0 && (
                  <div className="pt-4">
                    <p className="ui-eyebrow mb-2 px-1">移入其他分卷</p>
                    <div className="max-h-40 overflow-y-auto space-y-0.5">
                      {roots
                        .filter((r) => r.level === 'volume' && r.id !== hierarchyModalNode.node.parentId)
                        .map((vol) => (
                          <button
                            type="button"
                            key={vol.id}
                            onClick={() => {
                              moveToVolume(hierarchyModalNode.node.id, vol.id, currentProject.id);
                              toast.success(`已移入「${vol.title}」`);
                              setHierarchyModalNode(null);
                            }}
                            className="menu-item"
                          >
                            <Folder />
                            <span className="truncate">{vol.title}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Dialog>

      {projectTrashTarget && (
        <ConfirmPopover
          isOpen={true}
          anchorCoords={projectTrashTarget}
          onClose={() => setProjectTrashTarget(null)}
          onConfirm={async () => {
            const target = projectTrashTarget;
            try {
              await useProjectStore.getState().trashProject(target.id);
              toast.success(`《${target.name}》已移入回收站`);
            } catch (err) {
              showError('移入回收站', err);
            } finally {
              setProjectTrashTarget(null);
            }
          }}
          title="移入回收站"
          description={`《${projectTrashTarget.name}》会从书架移到回收站，可以找回。`}
          confirmText="移入回收站"
        />
      )}

      {/* 就近删除二次确认气泡 (Proximity Confirm Popover) */}
      {deleteConfirmTarget && currentProject && (
        <ConfirmPopover
          isOpen={true}
          anchorCoords={deleteConfirmTarget.coords}
          onClose={() => setDeleteConfirmTarget(null)}
          onConfirm={async () => {
            const target = deleteConfirmTarget;
            try {
              await deleteNode(target.id, currentProject.id);
              toast.info(`「${target.title}」已移入回收站`);
            } catch (err) {
              showError('移入回收站', err);
            } finally {
              setDeleteConfirmTarget(null);
            }
          }}
          title={`把这${deleteConfirmTarget.isVolume ? '一卷' : '一章'}移入回收站？`}
          description={
            <span>
              「{deleteConfirmTarget.title}」
              {deleteConfirmTarget.isVolume && (deleteConfirmTarget.childCount || 0) > 0
                ? `和卷下 ${deleteConfirmTarget.childCount} 章`
                : ''}
              会移到回收站，正文保留，可以恢复。
            </span>
          }
          confirmText="移入回收站"
        />
      )}
    </aside>
  );
};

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
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useSeriesStore } from '../../stores/series.store';
import { useHookStore } from '../../stores/hook.store';
import { usePacingStore } from '../../stores/pacing.store';
import { useUIStore } from '../../stores/ui.store';
import { Tooltip } from '../common/Tooltip';
import { ConfirmPopover } from '../common/ConfirmPopover';
import { ChapterTitleModal } from '../editor/ChapterTitleModal';
import type { OutlineNode } from '@shared/types/index.js';
import { subtreeWordCount } from '@shared/outline-words';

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
  } = useOutlineStore();
  const { toggleLeftSidebar, setIsGraphModalOpen, openWritingStylePanel, openAgentWithTab, agentActiveTab, isRightSidebarOpen } = useUIStore();
  const { getSeries, openSeriesModal } = useSeriesStore();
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
      toast.success(`已重命名为【${editingTitle.trim()}】`);
    } catch {
      toast.error('重命名失败');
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
      <div className="pt-10 pb-1 px-3 relative z-30">
        {/* 顶部交通灯避让与窗口拖拽安全区 */}
        <div data-tauri-drag-region className="absolute top-0 left-0 right-0 h-8 app-drag-region pointer-events-auto" />
        {/* 第一层：筑界品牌标识 + 全局工具操作 */}
        <div className="relative flex items-center justify-between gap-1 mb-2.5">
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
              <Tooltip content="人物与故事世界观图谱" side="bottom">
                <button
                  onClick={() => setIsGraphModalOpen(true)}
                  className="p-1.5 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition cursor-pointer"
                  aria-label="人物与故事世界观图谱"
                >
                  <Network className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            )}
            <Tooltip content="收起大纲侧栏" shortcut="⌘+Shift+L" side="bottom">
              <button
                onClick={toggleLeftSidebar}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition cursor-pointer"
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
              className="w-full min-w-0 flex items-center gap-1.5 px-1 py-1.5 rounded-md hover:bg-black/[0.04] dark:hover:bg-white/[0.05] group text-left cursor-pointer"
              aria-expanded={isProjectDropdownOpen}
              aria-haspopup="listbox"
            >
              <span className="min-w-0 truncate text-[15px] font-semibold text-[var(--label)]">
                {currentProject ? currentProject.name : '作品档案库'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 shrink-0 text-zinc-400 transition-transform ${
                  isProjectDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {currentSeries && (
              <p className="px-1 pb-0.5 text-[11px] text-zinc-400 dark:text-zinc-500 truncate">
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
                <div className="px-2 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-1.5 truncate min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: currentSeries?.color || 'var(--accent)' }}
                    />
                    {currentSeries ? (
                      <>
                        <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">系列</span>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                          {currentSeries.name}
                        </span>
                      </>
                    ) : (
                      <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">单本书</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-1 text-[11px] font-medium">
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        openWritingStylePanel();
                      }}
                      className="text-accent dark:text-accent-ink hover:underline cursor-pointer"
                      title={currentSeries ? '调整系列文风和这本书的人称' : '调整这本书的文风和人称'}
                    >
                      文风
                    </button>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        openSeriesModal(currentSeries?.id ?? null);
                      }}
                      className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline cursor-pointer"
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
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium'
                            : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-zinc-700 dark:text-zinc-200'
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
                            <span className="text-[10px] opacity-90 shrink-0 font-medium ml-1">当前</span>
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
                            className="p-1 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer shrink-0 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </Tooltip>
                      </div>
                    );
                  })}
                  {projects.length === 0 && (
                    <div className="text-xs text-zinc-400 dark:text-zinc-500 px-2 py-3 text-center">暂无作品</div>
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
                    className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5 text-accent" />
                    <span>开始新作品</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      useProjectStore.getState().setIsImportModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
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
                    className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-zinc-400" />
                    <span>打开作品回收站</span>
                  </button>
                  {currentProject && (
                    <button
                      onClick={() => {
                        projectTriggerRef.current?.focus();
                        setIsProjectDropdownOpen(false);
                        setIsExportModalOpen(true);
                      }}
                      className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                    >
                      <Download className="w-3.5 h-3.5 text-zinc-400" />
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
                      className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                    >
                      <Settings className="w-3.5 h-3.5 text-zinc-400" />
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
          <div className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider px-2 py-1.5 flex items-center justify-between">
            <span>我的作品 ({projects.length})</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => useProjectStore.getState().setIsImportModalOpen(true)}
                className="text-zinc-500 hover:text-accent dark:hover:text-accent-ink normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
                title="导入书稿"
              >
                <Upload className="w-3 h-3" />
                <span>导入</span>
              </button>
              <button
                onClick={() => useProjectStore.getState().setIsRecycleBinModalOpen(true)}
                className="text-zinc-400 hover:text-rose-600 normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
                title="打开回收站"
              >
                <Trash2 className="w-3 h-3" />
                <span>回收站</span>
              </button>
              <button
                onClick={() => useProjectStore.getState().startNewProject()}
                className="text-accent dark:text-accent-ink hover:underline normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>新建</span>
              </button>
            </div>
          </div>
          {projects.map((p) => (
            <div
              key={p.id}
              className="p-2.5 rounded-xl border border-zinc-100 dark:border-zinc-800/80 hover:border-accent/40 dark:hover:border-accent/40 bg-zinc-50/50 dark:bg-zinc-800/30 hover:bg-accent/5 dark:hover:bg-accent/10 cursor-pointer transition flex items-center justify-between group"
            >
              <div
                onClick={() => openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id))}
                className="truncate mr-2 flex-1"
              >
                <div className="font-semibold text-xs text-zinc-800 dark:text-zinc-200 truncate group-hover:text-accent dark:group-hover:text-accent-ink">
                  {p.name}
                </div>
                <div className="text-[10px] text-gray-400 truncate mt-0.5">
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
                  className="p-1 rounded opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400 hover:text-rose-600 transition-opacity cursor-pointer"
                  title="移入回收站"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                <ChevronRight
                  onClick={() => openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id))}
                  className="w-3.5 h-3.5 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity"
                />
              </div>
            </div>
          ))}
          {projects.length === 0 && (
            <div className="p-8 text-center text-xs text-gray-400 space-y-2">
              <BookOpen className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-700" />
              <p className="font-medium text-gray-600 dark:text-gray-300">暂无作品</p>
              <p className="text-[11px]">可在右侧主屏幕直接构思</p>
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

          <div className="flex items-center justify-between px-3 pt-3 pb-1">
            <span className="section-label">章节目录</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleAddChapterQuick}
                className="text-[12px] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                新章节
              </button>
              <button
                type="button"
                onClick={() => handleOpenAdd(null, 'volume')}
                className="text-[12px] text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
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
                className="p-2.5 mx-2 my-1.5 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200 dark:border-zinc-700 space-y-2 overflow-hidden shadow-xs"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setNewNodeLevel('chapter');
                        if (!newNodeParentId) {
                          const firstVol = roots.find((r) => r.level === 'volume');
                          if (firstVol) setNewNodeParentId(firstVol.id);
                        }
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${
                        newNodeLevel === 'chapter'
                          ? 'bg-accent text-white'
                          : 'bg-zinc-200/60 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      章节
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewNodeLevel('volume');
                        setNewNodeParentId(null);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition cursor-pointer ${
                        newNodeLevel === 'volume'
                          ? 'bg-accent text-white'
                          : 'bg-zinc-200/60 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      分卷
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddingNode(false)}
                    className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {newNodeLevel === 'chapter' && roots.some((r) => r.level === 'volume') && (
                  <div>
                    <label className="block text-[10px] font-medium text-zinc-500 mb-0.5">所属分卷</label>
                    <select
                      value={newNodeParentId || ''}
                      onChange={(e) => setNewNodeParentId(e.target.value || null)}
                      className="w-full text-xs px-2 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none text-zinc-800 dark:text-zinc-200"
                    >
                      <option value="">根目录 (独立章节)</option>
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
                    placeholder={newNodeLevel === 'volume' ? '例如：第一卷 雾夜迷案' : '例如：第 1 章 齿轮鸣响'}
                    value={newNodeTitle}
                    onChange={(e) => setNewNodeTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateConfirm();
                      if (e.key === 'Escape') setIsAddingNode(false);
                    }}
                    className="w-full text-xs px-2 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>

                <div className="flex justify-end gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setIsAddingNode(false)}
                    className="px-2 py-0.5 text-[10px] text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateConfirm}
                    disabled={!newNodeTitle.trim()}
                    className="btn-primary px-3 py-1 text-[10px] disabled:opacity-50 rounded-md font-medium transition cursor-pointer"
                  >
                    确定创建
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 树形节点主列表 */}
          <div className="flex-1 overflow-y-auto px-2 py-1">
            {filteredRoots.length === 0 ? (
              <div className="px-3 py-8 text-center space-y-3">
                <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
                  {searchQuery ? '没有这一章' : '还没有章节'}
                </p>
                {!searchQuery && (
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAdd(null, currentProject?.template === 'short-story' ? 'chapter' : 'volume')}
                      className="text-[13px] text-zinc-800 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white cursor-pointer"
                    >
                      {currentProject?.template === 'short-story' ? '添加第一章' : '添加第一卷'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
          filteredRoots.map((node) => {
            const isVolume = node.level === 'volume';
            const isExpanded = expandedVolumes[node.id] !== false; // 默认展开
            const isActive = activeNodeId === node.id;

            return (
              <div key={node.id} className="space-y-0.5">
                {/* 节点行 */}
                <div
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
                  className={`source-row group${isActive ? ' is-selected' : ''}${isVolume ? ' is-volume' : ''}`}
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
                        className="px-1.5 py-0.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-900 dark:border-zinc-100 rounded text-zinc-900 dark:text-zinc-100 outline-none w-full"
                      />
                    ) : (
                      <span
                        className="truncate"
                        onDoubleClick={(e) => handleStartInlineRename(node.id, node.title, e)}
                        title="双击直接编辑标题"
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
                              className="source-action p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded cursor-pointer"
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
                              className="source-action p-1 text-zinc-400 hover:text-accent hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                            </button>
                          </Tooltip>
                        )}
                        <Tooltip content="更多操作与层级调整" side="left">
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
                            className="source-action p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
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
                    {node.children.map((child) => {
                      const isChildActive = activeNodeId === child.id;
                      return (
                        <div
                          key={child.id}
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
                          className={`source-row group${isChildActive ? ' is-selected' : ''}`}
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
                                className="px-1.5 py-0.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-900 dark:border-zinc-100 rounded text-zinc-900 dark:text-zinc-100 outline-none w-full"
                              />
                            ) : (
                              <span
                                className="truncate"
                                onDoubleClick={(e) => handleStartInlineRename(child.id, child.title, e)}
                                title="双击直接编辑标题"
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
                                    className="source-action p-1 text-zinc-400 hover:text-accent hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                  </button>
                                </Tooltip>
                                <Tooltip content="更多操作与层级调整" side="left">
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
                                    className="source-action p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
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
        ] as const).map((item) => <button key={item.id} type="button"
          className={`story-material ${isRightSidebarOpen && agentActiveTab === item.id ? 'is-active' : ''}`}
          aria-pressed={isRightSidebarOpen && agentActiveTab === item.id}
          onClick={() => openAgentWithTab(item.id)}>
          <item.icon size={16} style={{ color: item.color }} /><span>{item.name}</span><span>整理</span>
        </button>)}
      </nav>}

      <div className="px-3 py-2 flex items-center justify-between gap-3 text-[11px] border-t border-[var(--separator)] text-[var(--label-secondary)]">
        <span className="tabular-nums">
          {currentProject ? `${totalWords.toLocaleString()} 字` : `${projects.length} 部`}
        </span>
        {currentProject && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                useHookStore.getState().loadHooks(currentProject.id);
                useHookStore.getState().setIsKanbanOpen(true);
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              伏笔
            </button>
            <button
              type="button"
              onClick={() => {
                usePacingStore.getState().analyzeProject(currentProject.id);
                usePacingStore.getState().setIsPacingModalOpen(true);
              }}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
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
              <Pencil className="w-3.5 h-3.5 text-zinc-400" />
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
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span>拟定标题</span>
              </button>
            )}

            {/* 分卷专属：在此卷下新增章节 */}
            {contextMenu.isVolume && (
              <button
                onClick={() => {
                  handleOpenAdd(contextMenu.node.id, 'chapter');
                  setContextMenu(null);
                }}
                className="menu-item"
              >
                <Plus className="w-3.5 h-3.5 text-accent" />
                <span>在此卷下新增章节</span>
              </button>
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
                  <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                  <span>同级上移</span>
                </button>
                <button
                  onClick={() => {
                    moveNode(contextMenu.node.id, 'down', currentProject.id);
                    setContextMenu(null);
                  }}
                  className="menu-item"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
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
                <span>调整层级与归属...</span>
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
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
              <span>移入回收站...</span>
            </button>
          </div>
        </>
      )}

      {/* 节点层级与所属分卷调整全屏防遮挡弹窗 */}
      <AnimatePresence>
        {hierarchyModalNode && currentProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-2xl p-4 space-y-3.5 select-none text-left"
            >
              <div className="flex items-center justify-between pb-2 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-xs">
                  <Layers className="w-4 h-4 text-accent" />
                  <span>调整层级与归属</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHierarchyModalNode(null)}
                  className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="text-xs text-zinc-600 dark:text-zinc-300">
                当前节点：<span className="font-semibold text-zinc-900 dark:text-zinc-100">【{hierarchyModalNode.node.title}】</span>
                <span className="text-[11px] text-zinc-400 ml-1">
                  ({hierarchyModalNode.isVolume ? '分卷' : '章节'})
                </span>
              </div>

              <div className="space-y-1.5 pt-1">
                {hierarchyModalNode.isVolume ? (
                  <button
                    onClick={() => {
                      changeNodeLevel(hierarchyModalNode.node.id, 'chapter', null, currentProject.id);
                      toast.success(`已将【${hierarchyModalNode.node.title}】降为独立章节`);
                      setHierarchyModalNode(null);
                    }}
                    className="w-full text-left p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-accent hover:bg-accent/5 dark:hover:bg-accent/10 transition cursor-pointer flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-zinc-400 group-hover:text-accent" />
                      <div>
                        <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">降为根目录独立章节</div>
                        <div className="text-[10px] text-zinc-400">原卷内属下章节将全部升为根目录独立章节，正文完好保留</div>
                      </div>
                    </div>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        changeNodeLevel(hierarchyModalNode.node.id, 'volume', null, currentProject.id);
                        toast.success(`已将【${hierarchyModalNode.node.title}】升为独立分卷`);
                        setHierarchyModalNode(null);
                      }}
                      className="w-full text-left p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-accent hover:bg-accent/5 dark:hover:bg-accent/10 transition cursor-pointer flex items-center justify-between group"
                    >
                      <div className="flex items-center gap-2">
                        <Folder className="w-4 h-4 text-accent" />
                        <div>
                          <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">升为独立顶级分卷 (Volume)</div>
                          <div className="text-[10px] text-zinc-400">改为分卷后，可以把其他章节收进来</div>
                        </div>
                      </div>
                    </button>

                    {hierarchyModalNode.node.parentId && (
                      <button
                        onClick={() => {
                          moveToVolume(hierarchyModalNode.node.id, null, currentProject.id);
                          toast.success(`已将【${hierarchyModalNode.node.title}】移出分卷至根目录`);
                          setHierarchyModalNode(null);
                        }}
                        className="w-full text-left p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-accent hover:bg-accent/5 dark:hover:bg-accent/10 transition cursor-pointer flex items-center justify-between group"
                      >
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-zinc-400 group-hover:text-accent" />
                          <div>
                            <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">移出当前分卷 (根目录独立)</div>
                            <div className="text-[10px] text-zinc-400">从所属卷中脱离，作为作品的顶级独立章节</div>
                          </div>
                        </div>
                      </button>
                    )}

                    {roots.filter((r) => r.level === 'volume' && r.id !== hierarchyModalNode.node.parentId).length > 0 && (
                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1">
                        <div className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider px-1">
                          移入其他分卷：
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                          {roots
                            .filter((r) => r.level === 'volume' && r.id !== hierarchyModalNode.node.parentId)
                            .map((vol) => (
                              <button
                                key={vol.id}
                                onClick={() => {
                                  moveToVolume(hierarchyModalNode.node.id, vol.id, currentProject.id);
                                  toast.success(`已移入【${vol.title}】`);
                                  setHierarchyModalNode(null);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs flex items-center gap-2 cursor-pointer transition"
                              >
                                <Folder className="w-3.5 h-3.5 text-accent shrink-0" />
                                <span className="truncate">{vol.title}</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setHierarchyModalNode(null)}
                  className="px-3 py-1 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 rounded cursor-pointer"
                >
                  关闭
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
            } catch {
              toast.error('移入回收站失败');
            } finally {
              setProjectTrashTarget(null);
            }
          }}
          title="移入回收站"
          description={`《${projectTrashTarget.name}》会从列表拿开，可以在回收站找回。`}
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
              toast.info(`已将${target.isVolume ? '分卷' : '章节'}【${target.title}】移入回收站`);
            } catch (err) {
              toast.error(`操作失败: ${(err as Error)?.message || '未知错误'}`);
            } finally {
              setDeleteConfirmTarget(null);
            }
          }}
          title={`确认将${deleteConfirmTarget.isVolume ? '分卷' : '章节'}移入回收站？`}
          description={
            <span>
              【{deleteConfirmTarget.title}】
              {deleteConfirmTarget.isVolume && (deleteConfirmTarget.childCount || 0) > 0
                ? `及卷下 ${deleteConfirmTarget.childCount} 个章节将安全移入回收站暂存。`
                : '将安全移入回收站暂存。'}
              正文草稿将完整保留，可随时在回收站中一键恢复或彻底清理。
            </span>
          }
          confirmText="移入回收站"
        />
      )}
    </aside>
  );
};

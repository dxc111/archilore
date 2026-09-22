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
  FolderOpen,
  FileText,
  Plus,
  Trash2,
  Key,
  Network,
  Home,
  BookOpen,
  Globe,
  Anchor,
  TrendingUp,
  PenTool,
  Pencil,
  Layers,
  AlertTriangle,
  MoreHorizontal,
  Settings,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useHookStore } from '../../stores/hook.store';
import { usePacingStore } from '../../stores/pacing.store';
import { useUIStore } from '../../stores/ui.store';
import { Tooltip } from '../common/Tooltip';
import { ChapterTitleModal } from '../editor/ChapterTitleModal';
import type { OutlineNode } from '@shared/types/index.js';

export const OutlineSidebar: React.FC = () => {
  const {
    currentProject,
    projects,
    openProject,
    setIsWizardOpen,
    setIsSettingsOpen,
    setIsBrandingModalOpen,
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
  const { toggleLeftSidebar, setIsGraphModalOpen, openWritingStylePanel } = useUIStore();
  const { getActiveWorkspace, setIsWorkspaceModalOpen, openWorkspaceModal } = useWorkspaceStore();
  const activeWorkspace = getActiveWorkspace();

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const projectDropdownRef = useRef<HTMLDivElement>(null);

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

  return (
    <aside className="w-full h-full border-r border-[#d4d4d8] dark:border-[#3F3F3F]/60 bg-white dark:bg-[#0A0B0B] flex flex-col select-none shrink-0 transition-all duration-200">
      {/* 顶栏：macOS 避让红绿灯按钮 (pt-10) + 筑界 Archilore 品牌标识 + 作品空间切换胶囊 */}
      <div className="pt-10 pb-2.5 px-3 border-b border-[#e4e4e7] dark:border-[#3F3F3F]/50 relative z-30 bg-[#EFEFEF]/60 dark:bg-[#141517]/90 backdrop-blur-md">
        {/* 顶部交通灯避让与窗口拖拽安全区 */}
        <div className="absolute top-0 left-0 right-0 h-8 app-drag-region pointer-events-auto" />
        {/* 第一层：筑界品牌标识 + 全局工具操作 */}
        <div className="relative flex items-center justify-between gap-1 mb-2.5">
          <button
            onClick={() => useProjectStore.setState({ currentProject: null })}
            className="flex items-center gap-2 app-drag-region select-none text-left cursor-pointer group hover:opacity-85 transition"
            title="点击返回作品主页"
          >
            <div className="w-6 h-6 rounded-md bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center text-white dark:text-zinc-900 shadow-xs shrink-0 font-serif font-bold text-xs">
              筑
            </div>
            <div className="flex items-baseline gap-1">
              <span className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100 font-sans">
                筑界
              </span>
              <span className="text-xs text-zinc-400 font-serif">Archilore</span>
            </div>
          </button>

          <div className="flex items-center gap-0.5 app-no-drag shrink-0">
            {currentProject && (
              <Tooltip content="返回作品主页" side="bottom">
                <button
                  onClick={() => useProjectStore.setState({ currentProject: null })}
                  className="p-1.5 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition cursor-pointer"
                  aria-label="返回作品主页"
                >
                  <Home className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            )}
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

        {/* 第二层：统一宇宙与作品切换胶囊 (Unified Context Selector) */}
        <div ref={projectDropdownRef} className="relative app-no-drag">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
              className="flex-1 min-w-0 flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141517] border border-zinc-200/90 dark:border-[#3F3F3F]/70 hover:border-[#5671CB]/60 dark:hover:border-[#5671CB]/60 shadow-2xs transition group text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 truncate min-w-0">
                <BookOpen className="w-3.5 h-3.5 text-[#5671CB] shrink-0" />
                <div className="truncate min-w-0">
                  <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate leading-tight">
                    {currentProject ? currentProject.name : '作品档案库'}
                  </div>
                  <div className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate flex items-center gap-1 mt-0.5 leading-none">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: activeWorkspace?.color || '#5671CB' }}
                    />
                    <span>{activeWorkspace?.name || '默认宇宙'}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 ml-1.5">
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-transform ${
                    isProjectDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {/* 作品设定快捷入口 */}
            {currentProject && (
              <Tooltip content="作品设定与书名工坊" side="bottom">
                <button
                  onClick={() => setIsBrandingModalOpen(true)}
                  className="p-2 rounded-lg bg-white dark:bg-[#141517] border border-zinc-200/90 dark:border-[#3F3F3F]/70 hover:border-[#5671CB] text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 shadow-2xs transition cursor-pointer shrink-0"
                  aria-label="作品设定与书名工坊"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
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
                className="absolute left-0 right-0 top-12 bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-700/80 rounded-xl shadow-xl z-50 p-1.5 space-y-1"
              >
                {/* 当前所属宇宙与快捷管理 */}
                <div className="px-2 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-1.5 truncate min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: activeWorkspace?.color || '#5671CB' }}
                    />
                    <span className="text-zinc-500 dark:text-zinc-400 text-[11px]">当前宇宙:</span>
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                      {activeWorkspace?.name || '默认宇宙'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 ml-1 text-[11px] font-medium">
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        openWritingStylePanel();
                      }}
                      className="text-[#5671CB] dark:text-[#8fa2eb] hover:underline cursor-pointer"
                      title="定制当前宇宙创作文风与伴写偏好"
                    >
                      文风
                    </button>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <button
                      onClick={() => {
                        setIsProjectDropdownOpen(false);
                        setIsWorkspaceModalOpen(true);
                      }}
                      className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:underline cursor-pointer"
                    >
                      管理
                    </button>
                  </div>
                </div>

                {/* 作品列表 */}
                <div className="text-[10px] uppercase font-semibold tracking-wider text-zinc-400 dark:text-zinc-500 px-2 py-1 flex items-center justify-between">
                  <span>作品列表</span>
                  <span className="text-[10px] font-normal font-mono">{projects.length} 部</span>
                </div>
                <div className="max-h-52 overflow-y-auto space-y-0.5 pr-0.5">
                  {projects.map((p) => {
                    const isSelected = currentProject?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        className={`group flex items-center justify-between px-2 py-1.5 text-xs rounded-lg transition ${
                          isSelected
                            ? 'bg-[#5671CB] text-white font-medium shadow-xs'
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
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await useProjectStore.getState().trashProject(p.id);
                                toast.success(`作品【${p.name}】已移入回收站`);
                              } catch {
                                toast.error('移入回收站失败');
                              }
                            }}
                            className={`p-1 rounded opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0 ${
                              isSelected
                                ? 'hover:bg-white/20 text-white/80 hover:text-white'
                                : 'hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400 hover:text-rose-600'
                            }`}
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

                {/* 底部快捷操作 */}
                <div className="border-t border-zinc-100 dark:border-zinc-800 pt-1 mt-1 space-y-0.5">
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      useProjectStore.getState().setIsNewProjectModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#5671CB]" />
                    <span>新建作品 (长篇/剧本/短篇)</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      useProjectStore.getState().setIsImportModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#5671CB]" />
                    <span>导入已有作品 (TXT)</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      setIsWizardOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-[#5671CB] dark:text-[#8fa2eb] font-medium hover:bg-[#5671CB]/10 rounded-lg flex items-center gap-2 cursor-pointer transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>灵感故事向导</span>
                  </button>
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
                        setIsProjectDropdownOpen(false);
                        setIsBrandingModalOpen(true);
                      }}
                      className="w-full text-left px-2.5 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800/80 rounded-lg flex items-center gap-2 cursor-pointer transition"
                    >
                      <Settings className="w-3.5 h-3.5 text-zinc-400" />
                      <span>作品设定与书名工坊</span>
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
                className="text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400 normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
                title="导入已有作品 (TXT)"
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
                onClick={() => useProjectStore.getState().setIsNewProjectModalOpen(true)}
                className="text-indigo-600 dark:text-indigo-400 hover:underline normal-case flex items-center gap-0.5 text-[11px] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>新建</span>
              </button>
            </div>
          </div>
          {projects.map((p) => (
            <div
              key={p.id}
              className="p-2.5 rounded-xl border border-gray-100 dark:border-gray-800/80 hover:border-indigo-300 dark:hover:border-indigo-700 bg-gray-50/50 dark:bg-gray-800/30 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 cursor-pointer transition flex items-center justify-between group"
            >
              <div
                onClick={() => openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id))}
                className="truncate mr-2 flex-1"
              >
                <div className="font-semibold text-xs text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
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
                  onClick={async (e) => {
                    e.stopPropagation();
                    try {
                      await useProjectStore.getState().trashProject(p.id);
                      toast.success(`作品【${p.name}】已移入回收站`);
                    } catch {
                      toast.error('移入回收站失败');
                    }
                  }}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400 hover:text-rose-600 transition cursor-pointer"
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
          {/* 搜索过滤与快捷新建 */}
          <div className="p-2 border-b border-gray-100 dark:border-gray-800 space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索章节或卷名..."
                className="w-full pl-7 pr-6 py-1 text-xs bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-indigo-500 transition placeholder:text-gray-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* 大纲树列表标题栏：纯粹专注大纲与新增卷章 */}
            <div className="flex items-center justify-between text-[11px] text-gray-500 px-1 pt-0.5">
              <span className="font-semibold text-xs text-zinc-700 dark:text-zinc-300">
                目录结构 ({roots.length} 卷)
              </span>
              <div className="flex items-center gap-1.5">
                <Tooltip content="新建卷 (Volume)" side="bottom">
                  <button
                    onClick={() => handleOpenAdd(null, 'volume')}
                    className="px-2 py-0.5 bg-gray-100 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-gray-800 dark:hover:bg-indigo-950/60 rounded-md text-[11px] font-medium transition flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>卷</span>
                  </button>
                </Tooltip>
                <Tooltip content="新建章 (Chapter)" side="bottom">
                  <button
                    onClick={handleAddChapterQuick}
                    className="px-2 py-0.5 bg-gray-100 hover:bg-indigo-50 hover:text-indigo-600 dark:bg-gray-800 dark:hover:bg-indigo-950/60 rounded-md text-[11px] font-medium transition flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>章</span>
                  </button>
                </Tooltip>
              </div>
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
                          ? 'bg-[#5671CB] text-white'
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
                          ? 'bg-[#5671CB] text-white'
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
                    className="w-full text-xs px-2 py-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-1 focus:ring-[#5671CB]"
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
                    className="btn-studio-primary px-3 py-1 text-[10px] disabled:opacity-50 rounded-md font-medium transition cursor-pointer"
                  >
                    确定创建
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* 树形节点主列表 */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredRoots.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-400 space-y-3">
                <BookOpen className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-700" />
                <p className="font-medium text-gray-600 dark:text-gray-300">
                  {searchQuery ? '无匹配章节' : '暂无大纲章节'}
                </p>
                {!searchQuery && (
                  <div className="flex flex-col gap-1.5 pt-1">
                    <button
                      onClick={() => handleOpenAdd(null, 'volume')}
                      className="btn-lively-primary px-3 py-1.5 font-semibold text-xs rounded-lg flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>添加第一卷</span>
                    </button>
                    <button
                      onClick={() => setIsWizardOpen(true)}
                      className="text-[11px] text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>AI 一句话生成大纲</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
          filteredRoots.map((node, nodeIdx) => {
            const isVolume = node.level === 'volume';
            const isExpanded = expandedVolumes[node.id] !== false; // 默认展开
            const isActive = activeNodeId === node.id;
            const isFirst = nodeIdx === 0;
            const isLast = nodeIdx === filteredRoots.length - 1;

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
                  className={`group flex items-center justify-between px-2.5 h-[34px] rounded-md text-xs cursor-pointer transition-colors relative ${
                    isActive
                      ? 'bg-zinc-200/70 dark:bg-zinc-800/80 text-zinc-900 dark:text-zinc-100 font-medium'
                      : isVolume
                      ? 'font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/40'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/40'
                  }`}
                >
                  {/* 选中指示条 */}
                  {isActive && (
                    <div className="absolute left-0 top-2 bottom-2 w-[2.5px] rounded-r-full bg-[#5671CB]" />
                  )}

                  <div className="flex items-center gap-1.5 truncate flex-1 min-w-0 mr-1">
                    {isVolume && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleVolume(node.id);
                        }}
                        className="p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                      </button>
                    )}
                    {isVolume ? (
                      isExpanded ? (
                        <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#5671CB]' : 'text-zinc-500'}`} />
                      ) : (
                        <Folder className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#5671CB]' : 'text-zinc-500'}`} />
                      )
                    ) : (
                      <FileText className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#5671CB]' : 'text-zinc-400'}`} />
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

                  <div className="flex items-center gap-0.5 shrink-0">
                    {/* 字数徽章 */}
                    {(() => {
                      const displayWords = isVolume
                        ? (node.children?.reduce((acc, c) => acc + (c.wordCount || 0), 0) || node.wordCount || 0)
                        : (node.wordCount || 0);
                      return displayWords > 0 ? (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                            isActive
                              ? 'bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/25 dark:text-[#9cb1f7] font-medium'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {displayWords}字
                        </span>
                      ) : null;
                    })()}

                    {/* 节点微操作组 */}
                    {currentProject && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        {isVolume && (
                          <Tooltip content="在此卷下新增章节" side="top">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenAdd(node.id, 'chapter');
                              }}
                              className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </Tooltip>
                        )}
                        {!isVolume && (
                          <Tooltip content="AI 智能起名 / 润色" side="top">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setChapterTitleModalNode({
                                  id: node.id,
                                  title: node.title,
                                });
                              }}
                              className="p-1 text-zinc-400 hover:text-[#5671CB] hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                            </button>
                          </Tooltip>
                        )}
                        <Tooltip content="更多操作与层级调整" side="left">
                          <button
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
                            className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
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
                  <div className="pl-4 pr-1 space-y-0.5 border-l border-zinc-200/60 dark:border-zinc-800/80 ml-3.5 my-0.5">
                    {node.children.map((child, childIdx) => {
                      const isChildActive = activeNodeId === child.id;
                      const isFirstChild = childIdx === 0;
                      const isLastChild = childIdx === node.children!.length - 1;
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
                          className={`group flex items-center justify-between px-2 h-[30px] rounded-md text-xs cursor-pointer transition-colors relative ${
                            isChildActive
                              ? 'bg-zinc-200/70 dark:bg-zinc-800/80 text-zinc-900 dark:text-zinc-100 font-medium'
                              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/40'
                          }`}
                        >
                          {/* 选中指示条 */}
                          {isChildActive && (
                            <div className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-full bg-[#5671CB]" />
                          )}

                          <div className="flex items-center gap-1.5 truncate flex-1 min-w-0 mr-1">
                            <FileText className={`w-3 h-3 shrink-0 ${isChildActive ? 'text-[#5671CB]' : 'text-zinc-400'}`} />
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

                          <div className="flex items-center gap-0.5 shrink-0">
                            {child.wordCount > 0 && (
                              <span
                                className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                                  isChildActive
                                    ? 'bg-[#5671CB]/10 text-[#5671CB] dark:bg-[#5671CB]/25 dark:text-[#9cb1f7] font-medium'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
                                }`}
                              >
                                {child.wordCount}字
                              </span>
                            )}

                            {/* 子章节微操作组 */}
                            {currentProject && (
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Tooltip content="AI 智能起名 / 润色" side="top">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setChapterTitleModalNode({
                                        id: child.id,
                                        title: child.title,
                                        volumeTitle: node.title,
                                      });
                                    }}
                                    className="p-1 text-zinc-400 hover:text-[#5671CB] hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
                                  >
                                    <Sparkles className="w-3 h-3" />
                                  </button>
                                </Tooltip>
                                <Tooltip content="更多操作与层级调整" side="left">
                                  <button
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
                                    className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/60 rounded transition cursor-pointer"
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

      {/* 底部信息栏与故事辅助微工具 */}
      <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/40 dark:bg-zinc-900/30">
        {currentProject && (
          <div className="px-2.5 py-1.5 flex items-center gap-1 border-b border-zinc-200/60 dark:border-zinc-800/60 text-[11px]">
            <button
              onClick={() => {
                useHookStore.getState().loadHooks(currentProject.id);
                useHookStore.getState().setIsKanbanOpen(true);
              }}
              className="flex-1 py-1 px-1.5 rounded-md hover:bg-zinc-200/60 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center gap-1 transition cursor-pointer"
              title="查看与管理全书伏笔暗线"
            >
              <Anchor className="w-3 h-3 text-zinc-400" />
              <span>伏笔看板</span>
            </button>
            <button
              onClick={() => {
                usePacingStore.getState().analyzeProject(currentProject.id);
                usePacingStore.getState().setIsPacingModalOpen(true);
              }}
              className="flex-1 py-1 px-1.5 rounded-md hover:bg-zinc-200/60 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center gap-1 transition cursor-pointer"
              title="全书情节心流与节奏波浪评估"
            >
              <TrendingUp className="w-3 h-3 text-zinc-400" />
              <span>心流评估</span>
            </button>
          </div>
        )}

        <div className="p-2.5 flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex justify-between items-center text-[11px]">
            <span>{currentProject ? '全书总字数' : '作品档案'}</span>
            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">
              {currentProject ? `${totalWords.toLocaleString()} 字` : `${projects.length} 部作品`}
            </span>
          </div>
          <div className="flex justify-between items-center pt-1 border-t border-zinc-100 dark:border-zinc-800/60 text-[11px]">
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="hover:text-zinc-800 dark:hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
            >
              <Key className="w-3 h-3 text-zinc-400" />
              <span>密钥设置</span>
            </button>
            <span className="text-[10px] bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 px-1.5 py-0.2 rounded font-mono">
              本地安全存储
            </span>
          </div>
        </div>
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
            className="z-50 w-52 bg-white/98 dark:bg-[#18181b]/98 backdrop-blur-md border border-zinc-200/90 dark:border-zinc-800 rounded-xl shadow-2xl p-1.5 text-xs space-y-0.5 animate-in fade-in zoom-in-95 select-none text-left"
          >
            {/* 重命名 */}
            <button
              onClick={() => {
                handleStartInlineRename(contextMenu.node.id, contextMenu.node.title);
                setContextMenu(null);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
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
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#5671CB]" />
                <span>AI 智能起名 / 润色</span>
              </button>
            )}

            {/* 分卷专属：在此卷下新增章节 */}
            {contextMenu.isVolume && (
              <button
                onClick={() => {
                  handleOpenAdd(contextMenu.node.id, 'chapter');
                  setContextMenu(null);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#5671CB]" />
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
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                  <span>同级上移</span>
                </button>
                <button
                  onClick={() => {
                    moveNode(contextMenu.node.id, 'down', currentProject.id);
                    setContextMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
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
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-[#5671CB]" />
                <span>调整层级与归属...</span>
              </button>
            )}

            <div className="h-px bg-zinc-100 dark:bg-zinc-800/80 my-1" />

            {/* 移入回收站 */}
            <button
              onClick={() => {
                const targetNode = contextMenu.node;
                const isVol = contextMenu.isVolume;
                setContextMenu(null);
                setDeleteConfirmTarget({
                  id: targetNode.id,
                  title: targetNode.title,
                  isVolume: isVol,
                  childCount: targetNode.children?.length || 0,
                });
              }}
              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-2 cursor-pointer transition-colors"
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
                  <Layers className="w-4 h-4 text-[#5671CB]" />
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
                    className="w-full text-left p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-[#5671CB] hover:bg-[#5671CB]/5 dark:hover:bg-[#5671CB]/10 transition cursor-pointer flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-zinc-400 group-hover:text-[#5671CB]" />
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
                      className="w-full text-left p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-[#5671CB] hover:bg-[#5671CB]/5 dark:hover:bg-[#5671CB]/10 transition cursor-pointer flex items-center justify-between group"
                    >
                      <div className="flex items-center gap-2">
                        <Folder className="w-4 h-4 text-[#5671CB]" />
                        <div>
                          <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">升为独立顶级分卷 (Volume)</div>
                          <div className="text-[10px] text-zinc-400">升级后可作为分卷母体，向其中收纳其他章节</div>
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
                        className="w-full text-left p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-[#5671CB] hover:bg-[#5671CB]/5 dark:hover:bg-[#5671CB]/10 transition cursor-pointer flex items-center justify-between group"
                      >
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-zinc-400 group-hover:text-[#5671CB]" />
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
                                <Folder className="w-3.5 h-3.5 text-[#5671CB] shrink-0" />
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

      {/* 删除二次确认全局防遮挡弹窗 */}
      <AnimatePresence>
        {deleteConfirmTarget && currentProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-2xl shadow-2xl p-4 space-y-3 select-none text-left"
            >
              <div className="flex items-start gap-2.5 text-zinc-900 dark:text-zinc-100 font-semibold text-sm">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <div>确认将{deleteConfirmTarget.isVolume ? '分卷' : '章节'}移入回收站？</div>
                  <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                    【{deleteConfirmTarget.title}】
                    {deleteConfirmTarget.isVolume && (deleteConfirmTarget.childCount || 0) > 0
                      ? `及卷下 ${deleteConfirmTarget.childCount} 个章节将安全移入回收站暂存。`
                      : '将安全移入回收站暂存。'}
                    正文草稿将完整保留，可随时在回收站中一键恢复或彻底清理。
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmTarget(null)}
                  className="px-3 py-1.5 rounded-lg text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={async () => {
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
                  className="px-3 py-1.5 rounded-lg text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium shadow-xs transition cursor-pointer"
                >
                  移入回收站
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </aside>
  );
};

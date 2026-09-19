// ============================================================================
// ArchiLore — 大纲树侧边栏组件 (Outline Sidebar - Lucide + Motion 升级版)
// 支持多级卷章折叠、即时搜索过滤、卷下新增章节与精密矢量图标
// ============================================================================

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  ChevronDown,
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
} from 'lucide-react';
import { toast } from 'sonner';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import { useUIStore } from '../../stores/ui.store';
import { Tooltip } from '../common/Tooltip';
import type { OutlineNode } from '@shared/types/index.js';

export const OutlineSidebar: React.FC = () => {
  const { currentProject, projects, openProject, setIsWizardOpen, setIsSettingsOpen } =
    useProjectStore();
  const { roots, activeNodeId, setActiveNodeId, createNode, deleteNode } = useOutlineStore();
  const { toggleLeftSidebar, setIsGraphModalOpen } = useUIStore();
  const { getActiveWorkspace, setIsWorkspaceModalOpen } = useWorkspaceStore();
  const activeWorkspace = getActiveWorkspace();

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedVolumes, setExpandedVolumes] = useState<Record<string, boolean>>({});
  const [isAddingNode, setIsAddingNode] = useState(false);
  const [newNodeTitle, setNewNodeTitle] = useState('');
  const [newNodeParentId, setNewNodeParentId] = useState<string | null>(null);
  const [newNodeLevel, setNewNodeLevel] = useState<'volume' | 'chapter'>('chapter');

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
    <aside className="w-full h-full border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col select-none shrink-0 transition-all duration-200">
      {/* 顶栏：macOS 避让红绿灯按钮 (pt-10) + 筑界 ArchiLore 品牌标识 + 作品空间切换胶囊 */}
      <div className="pt-10 pb-2.5 px-3 border-b border-gray-200 dark:border-gray-800 relative bg-gray-50/60 dark:bg-gray-900/60 backdrop-blur-sm">
        {/* 顶部交通灯避让与窗口拖拽安全区 */}
        <div className="absolute top-0 left-0 right-0 h-8 app-drag-region pointer-events-auto" />
        {/* 第一层：筑界品牌标识 + 全局工具操作 */}
        <div className="relative flex items-center justify-between gap-1 mb-2">
          <div className="flex items-center gap-2 app-drag-region select-none">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-tr from-sky-500 via-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-extrabold text-sm tracking-tight text-gray-900 dark:text-gray-100 font-sans">
                筑界
              </span>
              <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 font-mono tracking-wide">
                ArchiLore
              </span>
            </div>
          </div>

          <div className="flex items-center gap-0.5 app-no-drag shrink-0">
            {currentProject && (
              <Tooltip content="世界观与关系图谱" side="bottom">
                <button
                  onClick={() => setIsGraphModalOpen(true)}
                  className="p-1.5 text-gray-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg transition"
                >
                  <Network className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            )}
            <Tooltip content="一句话智能创世向导" side="bottom">
              <button
                onClick={() => setIsWizardOpen(true)}
                className="p-1.5 text-gray-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
            <Tooltip content="收起大纲侧栏" shortcut="⌘+Shift+L" side="bottom">
              <button
                onClick={toggleLeftSidebar}
                className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* IP 宇宙世界观母体切换入口 */}
        <div className="flex items-center justify-between mb-2 px-0.5 app-no-drag">
          <button
            onClick={() => setIsWorkspaceModalOpen(true)}
            className="flex items-center gap-1.5 text-left text-[11px] font-semibold text-gray-700 dark:text-gray-300 hover:text-sky-600 dark:hover:text-sky-400 transition truncate max-w-[210px] cursor-pointer group"
            title="点击切换或开辟 IP 宇宙"
          >
            <span
              className="w-2 h-2 rounded-full shrink-0 group-hover:scale-125 transition-transform"
              style={{ backgroundColor: activeWorkspace?.color || '#0ea5e9' }}
            />
            <span className="truncate">宇宙：{activeWorkspace?.name || '主创世宇宙'}</span>
            <ChevronDown className="w-3 h-3 text-gray-400 group-hover:text-sky-500 shrink-0" />
          </button>
          <button
            onClick={() => setIsWorkspaceModalOpen(true)}
            className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 hover:bg-sky-100 font-medium transition shrink-0"
          >
            管理宇宙
          </button>
        </div>

        {/* 第二层：作品空间切换胶囊 (Project Selector Pill) */}
        <div className="relative app-no-drag">
          <button
            onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800/90 border border-gray-200/90 dark:border-gray-700/80 hover:border-sky-400 dark:hover:border-sky-500/80 shadow-2xs transition group text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 truncate min-w-0">
              <BookOpen className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">
                {currentProject ? currentProject.name : '作品档案库'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {currentProject ? (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/80 text-sky-600 dark:text-sky-400 font-medium">
                  创作中
                </span>
              ) : (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 font-medium">
                  {projects.length} 部作品
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-gray-400 group-hover:text-gray-600 dark:group-hover:text-gray-300 transition-transform ${
                  isProjectDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </div>
          </button>

          {/* 项目切换下拉浮窗 */}
          <AnimatePresence>
            {isProjectDropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.12 }}
                className="absolute left-0 right-0 top-10 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl z-40 p-1.5 space-y-1"
              >
                {currentProject && (
                  <button
                    onClick={() => {
                      useProjectStore.setState({ currentProject: null });
                      setIsProjectDropdownOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-sky-600 dark:text-sky-400 font-medium hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg flex items-center gap-1.5 border-b border-gray-100 dark:border-gray-700/80 mb-1 pb-1.5"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>返回欢迎与创世中心</span>
                  </button>
                )}
                <div className="text-[10px] uppercase font-semibold tracking-wider text-gray-400 px-2 py-1 flex items-center justify-between">
                  <span>作品列表 (Projects)</span>
                  <span className="text-[9px] font-normal">{projects.length} 部</span>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id));
                        setIsProjectDropdownOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg truncate transition flex items-center justify-between ${
                        currentProject?.id === p.id
                          ? 'bg-sky-500 text-white font-medium'
                          : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200'
                      }`}
                    >
                      <span className="truncate">{p.name}</span>
                      {currentProject?.id === p.id && (
                        <span className="text-[9px] opacity-80 shrink-0">当前</span>
                      )}
                    </button>
                  ))}
                  {projects.length === 0 && (
                    <div className="text-xs text-gray-400 px-2 py-3 text-center">暂无历史作品</div>
                  )}
                </div>
                <div className="border-t border-gray-100 dark:border-gray-700 pt-1 mt-1 space-y-0.5">
                  <button
                    onClick={() => {
                      useProjectStore.getState().createBlankProject('未命名小说', 'novel');
                      setIsProjectDropdownOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-sky-600 dark:text-sky-400 font-medium hover:bg-sky-50 dark:hover:bg-sky-950 rounded-lg flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>新建空白作品</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      setIsWizardOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-purple-600 dark:text-purple-400 font-medium hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>✨ AI 一句话创世</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProjectDropdownOpen(false);
                      setIsWorkspaceModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-xs text-sky-600 dark:text-sky-400 font-medium hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-lg flex items-center gap-1.5"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-500" />
                    <span>切换 / 拓展 IP 宇宙...</span>
                  </button>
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
            <button
              onClick={() => useProjectStore.getState().createBlankProject('未命名长篇', 'novel')}
              className="text-sky-600 dark:text-sky-400 hover:underline normal-case flex items-center gap-0.5 text-[11px]"
            >
              <Plus className="w-3 h-3" />
              <span>新建</span>
            </button>
          </div>
          {projects.map((p) => (
            <div
              key={p.id}
              onClick={() => openProject(p.id).then(() => useOutlineStore.getState().loadOutline(p.id))}
              className="p-2.5 rounded-xl border border-gray-100 dark:border-gray-800/80 hover:border-sky-300 dark:hover:border-sky-700 bg-gray-50/50 dark:bg-gray-800/30 hover:bg-sky-50/50 dark:hover:bg-sky-950/30 cursor-pointer transition flex items-center justify-between group"
            >
              <div className="truncate mr-2">
                <div className="font-semibold text-xs text-gray-800 dark:text-gray-200 truncate group-hover:text-sky-600 dark:group-hover:text-sky-400">
                  {p.name}
                </div>
                <div className="text-[10px] text-gray-400 truncate mt-0.5">
                  {p.template === 'screenplay' ? '影视剧本' : '长篇小说'}
                </div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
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
                className="w-full pl-7 pr-6 py-1 text-xs bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-sky-500 transition placeholder:text-gray-400"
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

            <div className="flex items-center justify-between text-[11px] text-gray-500 px-1 pt-0.5">
              <span className="font-semibold uppercase tracking-wider text-[10px] text-gray-400">
                大纲树 ({roots.length} 卷/章)
              </span>
              <div className="flex items-center gap-1">
                <Tooltip content="新建卷 (Volume)" side="bottom">
                  <button
                    onClick={() => handleOpenAdd(null, 'volume')}
                    className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/60 rounded text-[10px] font-medium transition flex items-center gap-0.5"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>卷</span>
                  </button>
                </Tooltip>
                <Tooltip content="新建章 (Chapter)" side="bottom">
                  <button
                    onClick={() => handleOpenAdd(roots[0]?.id || null, 'chapter')}
                    className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/60 rounded text-[10px] font-medium transition flex items-center gap-0.5"
                  >
                    <Plus className="w-2.5 h-2.5" />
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
                className="p-2.5 mx-2 my-1.5 bg-sky-50/60 dark:bg-sky-950/40 rounded-xl border border-sky-200 dark:border-sky-800 space-y-1.5 overflow-hidden"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  <span>新增{newNodeLevel === 'volume' ? '卷节点' : '章节正文'}</span>
                  <span className="text-[10px] text-gray-400">
                    {newNodeParentId ? '所属卷' : '根目录'}
                  </span>
                </div>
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
                  className="w-full text-xs px-2 py-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-sky-500"
                />
                <div className="flex justify-end gap-1.5 pt-0.5">
                  <button
                    onClick={() => setIsAddingNode(false)}
                    className="px-2 py-0.5 text-[10px] text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-800 rounded"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleCreateConfirm}
                    disabled={!newNodeTitle.trim()}
                    className="px-2.5 py-0.5 text-[10px] bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded font-medium transition"
                  >
                    确定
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
                      className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 font-semibold text-xs rounded-lg hover:bg-sky-100 dark:hover:bg-sky-900 transition flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>添加第一卷</span>
                    </button>
                    <button
                      onClick={() => setIsWizardOpen(true)}
                      className="text-[11px] text-gray-400 hover:text-sky-600 transition flex items-center justify-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>AI 一句话生成大纲</span>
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
                  className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                    isActive
                      ? 'bg-sky-500 text-white font-medium shadow-xs'
                      : isVolume
                      ? 'font-bold text-gray-800 dark:text-gray-200 bg-gray-50/70 dark:bg-gray-800/40 hover:bg-gray-100 dark:hover:bg-gray-800'
                      : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    {isVolume && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleVolume(node.id);
                        }}
                        className="p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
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
                        <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    )}
                    <span className="truncate">{node.title}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {/* 字数徽章 */}
                    {node.wordCount > 0 && (
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                          isActive
                            ? 'bg-sky-600 text-sky-100'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                        }`}
                      >
                        {node.wordCount}字
                      </span>
                    )}

                    {/* 卷节点专属：快速向卷内添加子章节 */}
                    {isVolume && currentProject && (
                      <Tooltip content="在此卷下新增章节" side="left">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenAdd(node.id, 'chapter');
                          }}
                          className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-sky-500 p-0.5 rounded transition"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </Tooltip>
                    )}

                    {/* 删除节点按钮 */}
                    {currentProject && (
                      <Tooltip content="删除卷节点" side="left">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toast.warning(`确认彻底删除【${node.title}】？`, {
                              description: '该操作将同时移除该节点下的全部草稿与内容',
                              action: {
                                label: '确认删除',
                                onClick: () => {
                                  deleteNode(node.id, currentProject.id);
                                  toast.info(`已删除【${node.title}】`);
                                },
                              },
                              duration: 5000,
                            });
                          }}
                          className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-rose-500 p-0.5 rounded transition"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {/* 卷子章节列表 */}
                {isVolume && isExpanded && node.children && node.children.length > 0 && (
                  <div className="pl-4 space-y-0.5 border-l border-gray-100 dark:border-gray-800 ml-3">
                    {node.children.map((child) => {
                      const isChildActive = activeNodeId === child.id;
                      return (
                        <div
                          key={child.id}
                          onClick={() => setActiveNodeId(child.id)}
                          className={`group flex items-center justify-between px-2 py-1 rounded-md text-xs cursor-pointer transition ${
                            isChildActive
                              ? 'bg-sky-500 text-white font-medium shadow-xs'
                              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <FileText className="w-3 h-3 text-gray-400 shrink-0" />
                            <span className="truncate">{child.title}</span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {child.wordCount > 0 && (
                              <span
                                className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                                  isChildActive
                                    ? 'bg-sky-600 text-sky-100'
                                    : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                                }`}
                              >
                                {child.wordCount}字
                              </span>
                            )}
                            {currentProject && (
                              <Tooltip content="删除章节" side="left">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toast.warning(`确认删除章节【${child.title}】？`, {
                                      description: '该操作将同步清理该章节的全部正文',
                                      action: {
                                        label: '确认删除',
                                        onClick: () => {
                                          deleteNode(child.id, currentProject.id);
                                          toast.info(`已删除章节【${child.title}】`);
                                        },
                                      },
                                      duration: 5000,
                                    });
                                  }}
                                  className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-rose-500 p-0.5 rounded transition"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </Tooltip>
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

      {/* 底部信息栏 */}
      <div className="p-3 border-t border-gray-200 dark:border-gray-800 flex flex-col gap-1 text-xs text-gray-500 bg-gray-50/30 dark:bg-gray-900/30">
        <div className="flex justify-between items-center text-[11px]">
          <span>{currentProject ? '全书总字数' : '作品档案'}</span>
          <span className="font-mono font-semibold text-gray-700 dark:text-gray-300">
            {currentProject ? `${totalWords.toLocaleString()} 字` : `${projects.length} 部作品`}
          </span>
        </div>
        <div className="flex justify-between items-center pt-1 border-t border-gray-100 dark:border-gray-800/60 text-[11px]">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="hover:text-gray-800 dark:hover:text-gray-200 flex items-center gap-1"
          >
            <Key className="w-3 h-3 text-gray-400" />
            <span>密钥设置</span>
          </button>
          <span className="text-[10px] bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 px-1.5 py-0.5 rounded font-mono">
            Local-First
          </span>
        </div>
      </div>
    </aside>
  );
};

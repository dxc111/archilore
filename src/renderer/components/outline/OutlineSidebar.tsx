// ============================================================================
// ArchiLore — 大纲树侧边栏组件 (Outline Sidebar 进阶版)
// 支持多级卷章折叠、即时搜索过滤、卷下新增章节与状态标签
// ============================================================================

import React, { useState, useMemo } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useUIStore } from '../../stores/ui.store';
import type { OutlineNode } from '@shared/types/index.js';

export const OutlineSidebar: React.FC = () => {
  const { currentProject, projects, openProject, setIsWizardOpen, setIsSettingsOpen } =
    useProjectStore();
  const { roots, activeNodeId, setActiveNodeId, createNode, deleteNode } = useOutlineStore();
  const { toggleLeftSidebar } = useUIStore();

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
    <aside className="w-64 border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col h-full select-none shrink-0 transition-all duration-200">
      {/* 顶栏：macOS 避让红绿灯按钮 (pt-8) + 窗口拖拽区域 */}
      <div className="pt-8 pb-3 px-3 border-b border-gray-200 dark:border-gray-800 relative app-drag-region bg-gray-50/50 dark:bg-gray-900/50">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
            className="app-no-drag flex items-center gap-1.5 text-left font-bold text-sm truncate hover:opacity-80 transition"
          >
            <span className="text-base">🏛</span>
            <span className="truncate max-w-[110px]">
              {currentProject ? currentProject.name : '筑界 (ArchiLore)'}
            </span>
            <span className="text-xs text-gray-400">▾</span>
          </button>
          <div className="flex items-center gap-1 app-no-drag">
            <button
              onClick={() => setIsWizardOpen(true)}
              title="一句话创世向导"
              className="px-2 py-1 bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 text-xs font-semibold rounded-md hover:bg-sky-100 dark:hover:bg-sky-900 transition flex items-center gap-1 shadow-xs"
            >
              <span>✨</span> 创世
            </button>
            <button
              onClick={toggleLeftSidebar}
              title="收起大纲侧边栏 (⌘+Shift+L)"
              className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-200/50 dark:hover:bg-gray-700/50 rounded transition font-mono text-xs"
            >
              ❮
            </button>
          </div>
        </div>

        {/* 项目切换下拉浮窗 */}
        {isProjectDropdownOpen && (
          <div className="app-no-drag absolute left-3 right-3 top-20 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl z-30 p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100">
            <div className="text-[10px] uppercase font-semibold tracking-wider text-gray-400 px-2 py-1">
              历史作品库
            </div>
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  openProject(p.id);
                  setIsProjectDropdownOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 text-xs rounded-lg truncate transition ${
                  currentProject?.id === p.id
                    ? 'bg-sky-500 text-white font-medium'
                    : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200'
                }`}
              >
                {p.name}
              </button>
            ))}
            {projects.length === 0 && (
              <div className="text-xs text-gray-400 px-2 py-2 text-center">暂无项目</div>
            )}
            <div className="border-t border-gray-100 dark:border-gray-700 pt-1 mt-1">
              <button
                onClick={() => {
                  setIsWizardOpen(true);
                  setIsProjectDropdownOpen(false);
                }}
                className="w-full text-left px-2.5 py-1.5 text-xs text-sky-600 dark:text-sky-400 font-medium hover:bg-sky-50 dark:hover:bg-sky-950 rounded-lg flex items-center gap-1.5"
              >
                <span>+</span> 新建一句话故事
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 搜索过滤与快捷新建 */}
      <div className="p-2 border-b border-gray-100 dark:border-gray-800 space-y-1.5">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索章节或卷名..."
            className="w-full pl-6 pr-2 py-1 text-xs bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:ring-1 focus:ring-sky-500 transition placeholder:text-gray-400"
          />
          <span className="absolute left-2 top-1.5 text-[10px] text-gray-400">🔍</span>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1.5 text-[10px] text-gray-400 hover:text-gray-600"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center justify-between text-[11px] text-gray-500 px-1 pt-0.5">
          <span className="font-semibold uppercase tracking-wider text-[10px] text-gray-400">
            大纲树 ({roots.length} 卷/章)
          </span>
          {currentProject && (
            <div className="flex items-center gap-1">
              <button
                onClick={() => handleOpenAdd(null, 'volume')}
                className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/60 rounded text-[10px] font-medium transition"
                title="新建卷 (Volume)"
              >
                + 卷
              </button>
              <button
                onClick={() => handleOpenAdd(roots[0]?.id || null, 'chapter')}
                className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/60 rounded text-[10px] font-medium transition"
                title="新建章 (Chapter)"
              >
                + 章
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 节点新增内嵌表单 */}
      {isAddingNode && (
        <div className="p-2.5 mx-2 my-1.5 bg-sky-50/60 dark:bg-sky-950/40 rounded-xl border border-sky-200 dark:border-sky-800 space-y-1.5 animate-in fade-in zoom-in-95 duration-100">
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
        </div>
      )}

      {/* 树形节点主列表 */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredRoots.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-400 space-y-2">
            <p>{searchQuery ? '无匹配章节' : '尚未建立大纲树'}</p>
            {!searchQuery && (
              <button
                onClick={() => setIsWizardOpen(true)}
                className="text-sky-600 hover:underline font-medium text-xs block mx-auto"
              >
                点击通过向导初始化 ➔
              </button>
            )}
          </div>
        ) : (
          filteredRoots.map((node) => {
            const isVolume = node.level === 'volume';
            const isExpanded = expandedVolumes[node.id] !== false; // 默认展开
            const isActive = activeNodeId === node.id;
            const hasChildren = node.children && node.children.length > 0;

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
                        className="text-[10px] w-3 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                      >
                        {isExpanded ? '▼' : '▶'}
                      </button>
                    )}
                    <span>{isVolume ? '📁' : '📄'}</span>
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
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenAdd(node.id, 'chapter');
                        }}
                        title="在当前卷下新增章节"
                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-sky-500 px-1 text-xs"
                      >
                        +
                      </button>
                    )}

                    {/* 删除节点按钮 */}
                    {currentProject && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`确认删除【${node.title}】?`)) {
                            deleteNode(node.id, currentProject.id);
                          }
                        }}
                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 px-1 text-xs"
                      >
                        ×
                      </button>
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
                            <span className="text-[10px]">📖</span>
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
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirm(`确认删除章节【${child.title}】?`)) {
                                    deleteNode(child.id, currentProject.id);
                                  }
                                }}
                                className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 px-1 text-xs"
                              >
                                ×
                              </button>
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

      {/* 底部信息栏 */}
      <div className="p-3 border-t border-gray-200 dark:border-gray-800 flex flex-col gap-1 text-xs text-gray-500 bg-gray-50/30 dark:bg-gray-900/30">
        <div className="flex justify-between items-center text-[11px]">
          <span>全书总字数</span>
          <span className="font-mono font-semibold text-gray-700 dark:text-gray-300">
            {totalWords.toLocaleString()} 字
          </span>
        </div>
        <div className="flex justify-between items-center pt-1 border-t border-gray-100 dark:border-gray-800/60 text-[11px]">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="hover:text-gray-800 dark:hover:text-gray-200 flex items-center gap-1"
          >
            <span>🔑</span> 密钥设置
          </button>
          <span className="text-[10px] bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 px-1.5 py-0.5 rounded font-mono">
            Local-First
          </span>
        </div>
      </div>
    </aside>
  );
};

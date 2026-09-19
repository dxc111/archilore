// ============================================================================
// ArchiLore — 大纲树侧边栏组件 (Outline Sidebar)
// ============================================================================

import React, { useState } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';

export const OutlineSidebar: React.FC = () => {
  const { currentProject, projects, openProject, setIsWizardOpen, setIsSettingsOpen } =
    useProjectStore();
  const { roots, activeNodeId, setActiveNodeId, createNode, deleteNode } = useOutlineStore();

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [isAddingChapter, setIsAddingChapter] = useState(false);

  const handleAddChapter = async (parentId: string | null) => {
    if (!currentProject || !newChapterTitle.trim()) return;
    await createNode(currentProject.id, newChapterTitle.trim(), parentId, 'chapter');
    setNewChapterTitle('');
    setIsAddingChapter(false);
  };

  return (
    <aside className="w-64 border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col h-full select-none">
      {/* 顶栏：项目切换器 */}
      <div className="p-3 border-b border-gray-200 dark:border-gray-800 relative">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setIsProjectDropdownOpen(!isProjectDropdownOpen)}
            className="flex items-center gap-2 text-left font-bold text-sm truncate hover:opacity-80 transition"
          >
            <span className="text-base">🏛</span>
            <span className="truncate max-w-[140px]">
              {currentProject ? currentProject.name : '筑界 (ArchiLore)'}
            </span>
            <span className="text-xs text-gray-400">▾</span>
          </button>
          <button
            onClick={() => setIsWizardOpen(true)}
            title="一句话创世向导"
            className="px-2 py-1 bg-sky-50 dark:bg-sky-950 text-sky-600 dark:text-sky-400 text-xs font-semibold rounded-md hover:bg-sky-100 transition flex items-center gap-1"
          >
            <span>✨</span> 创世
          </button>
        </div>

        {/* 项目切换下拉浮窗 */}
        {isProjectDropdownOpen && (
          <div className="absolute left-3 right-3 top-12 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl z-30 p-1.5 space-y-1">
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

      {/* 目录大纲树展示 */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider flex justify-between items-center">
          <span>章节目录树</span>
          {currentProject && (
            <button
              onClick={() => setIsAddingChapter(!isAddingChapter)}
              className="text-gray-400 hover:text-sky-500 text-xs font-bold"
              title="新增章节"
            >
              +
            </button>
          )}
        </div>

        {isAddingChapter && (
          <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 mb-2">
            <input
              type="text"
              autoFocus
              placeholder="输入章节名称..."
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddChapter(roots[0]?.id || null);
                if (e.key === 'Escape') setIsAddingChapter(false);
              }}
              className="w-full text-xs px-2 py-1 bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded outline-none"
            />
            <div className="flex justify-end gap-1.5 mt-1.5">
              <button
                onClick={() => setIsAddingChapter(false)}
                className="px-2 py-0.5 text-[10px] text-gray-500 hover:bg-gray-200 rounded"
              >
                取消
              </button>
              <button
                onClick={() => handleAddChapter(roots[0]?.id || null)}
                className="px-2 py-0.5 text-[10px] bg-sky-600 text-white rounded font-medium"
              >
                确定
              </button>
            </div>
          </div>
        )}

        {roots.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-400">
            <p>尚未建立大纲树</p>
            <button
              onClick={() => setIsWizardOpen(true)}
              className="mt-3 text-sky-600 hover:underline font-medium"
            >
              点击通过向导初始化 ➔
            </button>
          </div>
        ) : (
          roots.map((node) => {
            const isVolume = node.level === 'volume';
            const isActive = activeNodeId === node.id;
            return (
              <div key={node.id} className="space-y-0.5">
                <div
                  onClick={() => setActiveNodeId(node.id)}
                  className={`group flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                    isActive
                      ? 'bg-sky-500 text-white font-medium'
                      : isVolume
                      ? 'font-semibold text-gray-800 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
                      : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                  }`}
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span>{isVolume ? '📖' : '📄'}</span>
                    <span className="truncate">{node.title}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {node.wordCount > 0 && (
                      <span
                        className={`text-[10px] px-1 rounded ${
                          isActive
                            ? 'bg-sky-600 text-sky-100'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                        }`}
                      >
                        {node.wordCount}字
                      </span>
                    )}
                    {currentProject && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`确认删除【${node.title}】?`)) {
                            deleteNode(node.id, currentProject.id);
                          }
                        }}
                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 px-1"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 底部功能栏 */}
      <div className="p-3 border-t border-gray-200 dark:border-gray-800 flex justify-between items-center text-xs text-gray-500">
        <button
          onClick={() => setIsSettingsOpen(true)}
          className="hover:text-gray-800 dark:hover:text-gray-200 flex items-center gap-1.5"
        >
          <span>🔑</span> BYOK 密钥配置
        </button>
        <span className="text-[10px] bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 px-1.5 py-0.5 rounded font-mono">
          Local-First
        </span>
      </div>
    </aside>
  );
};

// ============================================================================
// ArchiLore — 底部状态栏组件 (StatusBar)
// 展示今日字数达成率、全书进度、存盘状态与专注模式快捷控制
// ============================================================================

import React from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useUIStore } from '../../stores/ui.store';

export const StatusBar: React.FC = () => {
  const { currentProject, setIsSettingsOpen } = useProjectStore();
  const { activeNode, roots } = useOutlineStore();
  const { isSaving, todayWordCount, dailyTarget, setDailyTarget } = useEditorStore();
  const {
    isZenMode,
    toggleZenMode,
    isLeftSidebarOpen,
    toggleLeftSidebar,
    isRightSidebarOpen,
    toggleRightSidebar,
  } = useUIStore();

  const totalWords = roots.reduce((acc, r) => acc + (r.wordCount || 0), 0);
  const target = dailyTarget || 4000;
  const progressPercent = Math.min(100, Math.round((todayWordCount / target) * 100));

  const handleEditTarget = () => {
    const input = prompt('设置今日写作目标字数 (例如 3000 或 5000):', String(target));
    if (input && !isNaN(Number(input)) && Number(input) > 0) {
      setDailyTarget(Number(input));
    }
  };

  return (
    <footer className="h-7 border-t border-gray-200 dark:border-gray-800 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md px-3 text-[11px] text-gray-500 dark:text-gray-400 flex items-center justify-between select-none z-20 shrink-0">
      {/* 左侧：侧边栏切换 + 章节导航信息 */}
      <div className="flex items-center gap-2 truncate">
        <button
          onClick={toggleLeftSidebar}
          title={`${isLeftSidebarOpen ? '收起' : '展开'}大纲树侧边栏 (⌘+Shift+L)`}
          className={`px-1.5 py-0.5 rounded transition ${
            isLeftSidebarOpen
              ? 'text-sky-600 dark:text-sky-400 font-semibold bg-sky-50 dark:bg-sky-950/60'
              : 'hover:text-gray-700 dark:hover:text-gray-200'
          }`}
        >
          ☰ 大纲
        </button>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {currentProject && (
          <span className="truncate max-w-[140px] font-medium text-gray-700 dark:text-gray-300">
            {currentProject.name}
          </span>
        )}

        {activeNode && (
          <>
            <span className="text-gray-300 dark:text-gray-700">›</span>
            <span className="truncate max-w-[180px] font-medium text-gray-800 dark:text-gray-200">
              {activeNode.title}
            </span>
            <span className="text-[10px] text-gray-400">({activeNode.wordCount || 0} 字)</span>
          </>
        )}
      </div>

      {/* 中间：今日目标字数进度 */}
      <div className="flex items-center gap-2">
        <button
          onClick={handleEditTarget}
          title="点击调整今日目标字数"
          className="hover:underline flex items-center gap-1.5 transition text-gray-600 dark:text-gray-300"
        >
          <span>🎯 今日目标:</span>
          <span className="font-mono font-semibold text-gray-800 dark:text-gray-100">
            {todayWordCount.toLocaleString()}
          </span>
          <span>/</span>
          <span className="font-mono text-gray-500">{target.toLocaleString()} 字</span>
          <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
            ({progressPercent}%)
          </span>
        </button>

        <div className="w-20 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden hidden sm:block">
          <div
            className="bg-sky-500 h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <span className="text-gray-300 dark:text-gray-700 hidden sm:inline">|</span>

        <span className="text-[10px] text-gray-400 hidden sm:inline">
          全书累计: {totalWords.toLocaleString()} 字
        </span>
      </div>

      {/* 右侧：保存状态 + 专注模式 + 伴写侧栏切换 + 密钥设置 */}
      <div className="flex items-center gap-2">
        {/* 存盘状态指示 */}
        <div className="flex items-center gap-1 text-[10px]">
          {isSaving ? (
            <span className="text-amber-500 flex items-center gap-1 font-medium animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              正在存盘...
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              已存盘
            </span>
          )}
        </div>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 专注模式快捷开关 */}
        <button
          onClick={toggleZenMode}
          title="专注模式：隐藏所有侧边栏，沉浸式创作 (快捷键: ⌘\)"
          className={`px-1.5 py-0.5 rounded text-[11px] transition flex items-center gap-1 ${
            isZenMode
              ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 font-semibold'
              : 'hover:text-gray-800 dark:hover:text-gray-200'
          }`}
        >
          <span>⛶</span>
          <span>{isZenMode ? '退出专注' : '专注模式'}</span>
          <kbd className="hidden lg:inline text-[9px] opacity-70 bg-gray-100 dark:bg-gray-800 px-1 rounded">
            ⌘\
          </kbd>
        </button>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 伴写面板切换开关 */}
        <button
          onClick={toggleRightSidebar}
          title={`${isRightSidebarOpen ? '收起' : '展开'}伴写助手面板 (⌘+Shift+R)`}
          className={`px-1.5 py-0.5 rounded transition ${
            isRightSidebarOpen
              ? 'text-sky-600 dark:text-sky-400 font-semibold bg-sky-50 dark:bg-sky-950/60'
              : 'hover:text-gray-700 dark:hover:text-gray-200'
          }`}
        >
          🤖 伴写
        </button>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 快捷设置 */}
        <button
          onClick={() => setIsSettingsOpen(true)}
          title="BYOK 密钥配置与系统设置"
          className="hover:text-gray-800 dark:hover:text-gray-200 px-1 py-0.5 rounded transition flex items-center gap-1"
        >
          <span>⚙️</span>
          <span className="hidden sm:inline">设置</span>
        </button>
      </div>
    </footer>
  );
};

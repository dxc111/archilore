// ============================================================================
// ArchiLore — 底部状态栏组件 (StatusBar - Lucide 矢量精制版)
// 展示今日字数达成率、全书进度、存盘状态与专注模式快捷控制
// ============================================================================

import React, { useState } from 'react';
import {
  PanelLeft,
  Target,
  Check,
  Loader2,
  Maximize2,
  Minimize2,
  Bot,
  Settings,
  ChevronRight,
  Network,
  Search,
} from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { useEditorStore } from '../../stores/editor.store';
import { useUIStore } from '../../stores/ui.store';
import { Tooltip } from './Tooltip';
import { DailyGoalPopover } from './DailyGoalPopover';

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
    toggleCommandPalette,
    toggleGraphModal,
  } = useUIStore();

  const [isGoalPopoverOpen, setIsGoalPopoverOpen] = useState(false);

  const totalWords = roots.reduce((acc, r) => acc + (r.wordCount || 0), 0);
  const target = dailyTarget || 4000;
  const progressPercent = Math.min(100, Math.round((todayWordCount / target) * 100));

  return (
    <footer className="h-7 border-t border-gray-200 dark:border-gray-800 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md px-3 text-[11px] text-gray-500 dark:text-gray-400 flex items-center justify-between select-none z-20 shrink-0 relative">
      {/* 左侧：侧边栏切换 + 章节导航信息 */}
      <div className="flex items-center gap-2 truncate">
        <Tooltip content={isLeftSidebarOpen ? "收起大纲树" : "展开大纲树"} shortcut="⌘+Shift+L" side="top">
          <button
            onClick={toggleLeftSidebar}
            className={`px-1.5 py-0.5 rounded transition flex items-center gap-1 ${
              isLeftSidebarOpen
                ? 'text-sky-600 dark:text-sky-400 font-semibold bg-sky-50 dark:bg-sky-950/60'
                : 'hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span>大纲</span>
          </button>
        </Tooltip>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {currentProject && (
          <span className="truncate max-w-[140px] font-medium text-gray-700 dark:text-gray-300">
            {currentProject.name}
          </span>
        )}

        {activeNode && (
          <>
            <ChevronRight className="w-3 h-3 text-gray-400" />
            <span className="truncate max-w-[180px] font-medium text-gray-800 dark:text-gray-200">
              {activeNode.title}
            </span>
            <span className="text-[10px] text-gray-400 font-mono">({activeNode.wordCount || 0} 字)</span>
          </>
        )}
      </div>

      {/* 中间：今日目标字数进度 */}
      <div className="flex items-center gap-2">
        <Tooltip content="点击调整今日目标字数" side="top">
          <button
            onClick={() => setIsGoalPopoverOpen(!isGoalPopoverOpen)}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md transition cursor-pointer ${
              isGoalPopoverOpen
                ? 'bg-sky-50 dark:bg-sky-950/70 text-sky-600 dark:text-sky-400 font-semibold ring-1 ring-sky-300 dark:ring-sky-700'
                : 'hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-300'
            }`}
          >
            <Target className="w-3.5 h-3.5 text-sky-500" />
            <span>今日目标:</span>
            <span className="font-mono font-semibold text-gray-800 dark:text-gray-100">
              {todayWordCount.toLocaleString()}
            </span>
            <span>/</span>
            <span className="font-mono text-gray-500">{target.toLocaleString()} 字</span>
            <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
              ({progressPercent}%)
            </span>
          </button>
        </Tooltip>

        <div className="w-20 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden hidden sm:block">
          <div
            className="bg-sky-500 h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <span className="text-gray-300 dark:text-gray-700 hidden sm:inline">|</span>

        <span className="text-[10px] text-gray-400 hidden sm:inline font-mono">
          全书累计: {totalWords.toLocaleString()} 字
        </span>
      </div>

      {/* 右侧：命令面板 + 图谱画布 + 存盘状态 + 专注模式 + 伴写侧栏切换 + 密钥设置 */}
      <div className="flex items-center gap-2">
        {/* 全局命令面板唤出入口 */}
        <Tooltip content="唤出快捷命令面板" shortcut="⌘K" side="top">
          <button
            onClick={toggleCommandPalette}
            className="px-1.5 py-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-sky-600 dark:text-sky-400 font-medium flex items-center gap-1 transition"
          >
            <Search className="w-3 h-3" />
            <span className="font-mono text-[10px]">⌘K 指令</span>
          </button>
        </Tooltip>

        {/* 关系图谱画布入口 */}
        <Tooltip content="打开世界观与人物关系图谱" side="top">
          <button
            onClick={toggleGraphModal}
            className="px-1.5 py-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-purple-600 dark:text-purple-400 font-medium flex items-center gap-1 transition"
          >
            <Network className="w-3 h-3" />
            <span className="hidden xl:inline">图谱</span>
          </button>
        </Tooltip>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 存盘状态指示 */}
        <div className="flex items-center gap-1 text-[10px]">
          {isSaving ? (
            <span className="text-amber-500 flex items-center gap-1 font-medium animate-pulse">
              <Loader2 className="w-3 h-3 animate-spin text-amber-500" />
              正在存盘...
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
              <Check className="w-3 h-3 text-emerald-500" />
              已存盘
            </span>
          )}
        </div>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 专注模式快捷开关 */}
        <Tooltip content={isZenMode ? "退出专注模式" : "开启沉浸专注模式"} shortcut="⌘\" side="top">
          <button
            onClick={toggleZenMode}
            className={`px-1.5 py-0.5 rounded text-[11px] transition flex items-center gap-1 ${
              isZenMode
                ? 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 font-semibold'
                : 'hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            {isZenMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            <span>{isZenMode ? '退出专注' : '专注模式'}</span>
          </button>
        </Tooltip>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 伴写面板切换开关 */}
        <Tooltip content={isRightSidebarOpen ? "收起伴写面板" : "展开伴写面板"} shortcut="⌘+Shift+R" side="top">
          <button
            onClick={toggleRightSidebar}
            className={`px-1.5 py-0.5 rounded transition flex items-center gap-1 ${
              isRightSidebarOpen
                ? 'text-sky-600 dark:text-sky-400 font-semibold bg-sky-50 dark:bg-sky-950/60'
                : 'hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>伴写</span>
          </button>
        </Tooltip>

        <span className="text-gray-300 dark:text-gray-700">|</span>

        {/* 快捷设置 */}
        <Tooltip content="BYOK 密钥配置与系统设置" side="top">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="hover:text-gray-800 dark:hover:text-gray-200 px-1 py-0.5 rounded transition flex items-center gap-1"
          >
            <Settings className="w-3 h-3" />
            <span className="hidden sm:inline">设置</span>
          </button>
        </Tooltip>
      </div>

      {/* 今日目标调整浮窗 */}
      <DailyGoalPopover
        isOpen={isGoalPopoverOpen}
        onClose={() => setIsGoalPopoverOpen(false)}
      />
    </footer>
  );
};

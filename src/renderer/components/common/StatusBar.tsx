// ============================================================================
// Archilore — 底部状态栏组件 (StatusBar - Refactoring UI 静心极简版)
// 保持底部视野宁静：仅呈现当前章节信息、今日进度与必要状态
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
  const { isSaving, saveError, todayWordCount, dailyTarget } = useEditorStore();
  const {
    isZenMode,
    toggleZenMode,
    isLeftSidebarOpen,
    toggleLeftSidebar,
    isRightSidebarOpen,
    toggleRightSidebar,
    toggleCommandPalette,
  } = useUIStore();

  const [isGoalPopoverOpen, setIsGoalPopoverOpen] = useState(false);

  const totalWords = roots.reduce((acc, r) => acc + (r.wordCount || 0), 0);
  const target = dailyTarget || 4000;
  const progressPercent = Math.min(100, Math.round((todayWordCount / target) * 100));

  return (
    <footer className="h-7 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#0A0B0B]/95 backdrop-blur-md px-3 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center justify-between select-none z-20 shrink-0 relative">
      {/* 左侧：侧边栏展开 + 当前作品与章节路径 */}
      <div className="flex items-center gap-2 min-w-0 shrink whitespace-nowrap">
        <Tooltip content={isLeftSidebarOpen ? "收起大纲树" : "展开大纲树"} shortcut="⌘+Shift+L" side="top">
          <button
            onClick={toggleLeftSidebar}
            className={`px-1.5 py-0.5 rounded transition flex items-center gap-1 shrink-0 ${
              isLeftSidebarOpen
                ? 'text-[#5671CB] font-medium bg-[#5671CB]/10 dark:bg-[#5671CB]/20'
                : 'hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">大纲</span>
          </button>
        </Tooltip>

        {currentProject && (
          <span className="truncate max-w-[100px] md:max-w-[140px] text-zinc-700 dark:text-zinc-300 font-medium">
            {currentProject.name}
          </span>
        )}

        {activeNode && (
          <>
            <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
            <span className="truncate max-w-[100px] md:max-w-[180px] text-zinc-800 dark:text-zinc-200 font-medium">
              {activeNode.title}
            </span>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono hidden md:inline shrink-0">
              ({activeNode.wordCount || 0} 字)
            </span>
          </>
        )}
      </div>

      {/* 中间：今日目标字数进度 */}
      <div className="relative flex items-center gap-2.5 shrink-0 whitespace-nowrap">
        <Tooltip content="点击调整今日目标字数" side="top">
          <button
            onClick={() => setIsGoalPopoverOpen(!isGoalPopoverOpen)}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md transition cursor-pointer shrink-0 ${
              isGoalPopoverOpen
                ? 'bg-[#5671CB]/10 dark:bg-[#5671CB]/20 text-[#5671CB] dark:text-[#9cb1f7] font-semibold'
                : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Target className="w-3.5 h-3.5 text-[#5671CB] shrink-0" />
            <span className="hidden sm:inline text-zinc-500 dark:text-zinc-400">今日:</span>
            <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-100">
              {todayWordCount.toLocaleString()}
            </span>
            <span className="text-zinc-300 dark:text-zinc-600">/</span>
            <span className="font-mono text-zinc-500 dark:text-zinc-400">{target.toLocaleString()} 字</span>
            <span className="text-[10px] font-medium text-[#5671CB] dark:text-[#9cb1f7] font-mono">
              ({progressPercent}%)
            </span>
          </button>
        </Tooltip>

        <div className="w-14 h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden hidden md:block shrink-0">
          <div
            className="bg-[#5671CB] h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <span className="text-[10px] text-zinc-400 dark:text-zinc-500 hidden lg:inline font-mono shrink-0 ml-1">
          全书 {totalWords.toLocaleString()} 字
        </span>

        {/* 今日目标调整浮窗 (挂载于目标按钮居中正上方) */}
        <DailyGoalPopover
          isOpen={isGoalPopoverOpen}
          onClose={() => setIsGoalPopoverOpen(false)}
        />
      </div>

      {/* 右侧：存盘指示 + 专注模式 + 助手侧栏 + 快捷指令 & 设置 */}
      <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
        {/* 存盘状态指示 */}
        <div className="flex items-center gap-1 text-[10px] shrink-0 font-mono pr-1">
          {saveError ? (
            <span className="text-amber-600 flex items-center gap-1 font-medium shrink-0">
              <span>尚未写入磁盘</span>
            </span>
          ) : isSaving ? (
            <span className="text-amber-500 flex items-center gap-1 font-medium animate-pulse shrink-0">
              <Loader2 className="w-3 h-3 animate-spin text-amber-500 shrink-0" />
              <span className="hidden sm:inline">正在保存</span>
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium shrink-0">
              <Check className="w-3 h-3 text-emerald-500 shrink-0" />
              <span className="hidden sm:inline">已存盘</span>
            </span>
          )}
        </div>

        {/* 专注模式快捷开关 */}
        <Tooltip content={isZenMode ? "退出专注模式 (⌘\\)" : "开启沉浸专注模式 (⌘\\)"} shortcut="⌘\" side="top">
          <button
            onClick={toggleZenMode}
            className={`px-2 py-0.5 rounded text-[11px] transition flex items-center gap-1 shrink-0 ${
              isZenMode
                ? 'bg-[#5671CB]/15 text-[#5671CB] dark:text-[#9cb1f7] font-semibold'
                : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            {isZenMode ? <Minimize2 className="w-3 h-3 shrink-0" /> : <Maximize2 className="w-3 h-3 shrink-0" />}
            <span className="hidden lg:inline">{isZenMode ? '退出专注' : '专注模式'}</span>
          </button>
        </Tooltip>

        {/* 伴写面板切换开关 */}
        <Tooltip content={isRightSidebarOpen ? "收起助手面板" : "展开助手面板"} shortcut="⌘+Shift+R" side="top">
          <button
            onClick={toggleRightSidebar}
            className={`px-2 py-0.5 rounded transition flex items-center gap-1 shrink-0 ${
              isRightSidebarOpen
                ? 'text-[#5671CB] font-semibold bg-[#5671CB]/10 dark:bg-[#5671CB]/20'
                : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span>助手</span>
          </button>
        </Tooltip>

        {/* 全局命令面板唤出入口 */}
        <Tooltip content="唤出快捷命令面板 (⌘K)" shortcut="⌘K" side="top">
          <button
            onClick={toggleCommandPalette}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition shrink-0"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
          </button>
        </Tooltip>

        {/* 快捷设置 */}
        <Tooltip content="系统与模型密钥设置" side="top">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition shrink-0"
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
          </button>
        </Tooltip>
      </div>
    </footer>
  );
};

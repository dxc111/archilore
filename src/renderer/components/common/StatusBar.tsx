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
import { subtreeWordCount } from '@shared/outline-words';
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

  const totalWords = roots.reduce((acc, node) => acc + subtreeWordCount(node), 0);
  const target = dailyTarget || 4000;
  const progressPercent = Math.min(100, Math.round((todayWordCount / target) * 100));

  return (
    <footer className="h-7 border-t border-[var(--separator)] bg-[var(--sidebar)] px-2 text-[11px] text-[var(--label-secondary)] flex items-center justify-between select-none z-20 shrink-0 relative">
      {/* 左侧：侧边栏展开 + 当前作品与章节路径 */}
      <div className="flex items-center gap-2 min-w-0 shrink whitespace-nowrap">
        {currentProject && (
        <Tooltip content={isLeftSidebarOpen ? "收起大纲树" : "展开大纲树"} shortcut="⌘+Shift+L" side="top">
          <button
            type="button"
            aria-label={isLeftSidebarOpen ? "收起大纲" : "展开大纲"}
            onClick={toggleLeftSidebar}
            className={`h-5 px-1.5 rounded-md flex items-center gap-1 shrink-0 ${
              isLeftSidebarOpen
                ? 'bg-[var(--fill-secondary)] text-[var(--label)]'
                : 'hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)]'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">大纲</span>
          </button>
        </Tooltip>
        )}

        {currentProject && (
          <span className="truncate max-w-[100px] md:max-w-[140px] text-[var(--label)]">
            {currentProject.name}
          </span>
        )}

        {activeNode && (
          <>
            <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0" />
            <span className="truncate max-w-[100px] md:max-w-[180px] text-[var(--label)]">
              {activeNode.title}
            </span>
            <span className="text-[11px] text-[var(--label-tertiary)] tabular-nums hidden md:inline shrink-0">
              ({activeNode.wordCount || 0} 字)
            </span>
          </>
        )}
      </div>

      {/* 中间：今日目标字数进度 */}
      <div className="relative flex items-center gap-2.5 shrink-0 whitespace-nowrap">
        {currentProject && (
        <>
        <Tooltip content="点击调整今日目标字数" side="top">
          <button
            type="button"
            onClick={() => setIsGoalPopoverOpen(!isGoalPopoverOpen)}
            className={`flex items-center gap-1.5 h-5 px-2 rounded-md cursor-pointer shrink-0 ${
              isGoalPopoverOpen
                ? 'bg-[var(--fill-secondary)] text-[var(--label)]'
                : 'hover:bg-[var(--fill-tertiary)] text-[var(--label-secondary)]'
            }`}
          >
            <Target className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">今日</span>
            <span className="tabular-nums text-[var(--label)]">
              {todayWordCount.toLocaleString()}
            </span>
            <span className="text-[var(--label-tertiary)]">/</span>
            <span className="tabular-nums">{target.toLocaleString()} 字</span>
            <span className="tabular-nums text-[var(--label-tertiary)]">
              {progressPercent}%
            </span>
          </button>
        </Tooltip>

        <div className="w-14 h-1 bg-[var(--fill-secondary)] rounded-full overflow-hidden hidden md:block shrink-0">
          <div
            className="bg-[var(--accent)] h-full rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <span className="text-[11px] text-[var(--label-tertiary)] hidden lg:inline tabular-nums shrink-0 ml-1">
          全书 {totalWords.toLocaleString()} 字
        </span>

        {/* 今日目标调整浮窗 (挂载于目标按钮居中正上方) */}
        <DailyGoalPopover
          isOpen={isGoalPopoverOpen}
          onClose={() => setIsGoalPopoverOpen(false)}
        />
        </>
        )}
      </div>

      {/* 右侧：存盘指示 + 专注模式 + 助手侧栏 + 快捷指令 & 设置 */}
      <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
        {/* 存盘状态指示 */}
        {currentProject && (
        <div className="flex items-center gap-1 text-[11px] shrink-0 pr-1">
          {saveError ? (
            <span className="text-amber-600 flex items-center gap-1 font-medium shrink-0">
              <span>尚未写入磁盘</span>
            </span>
          ) : isSaving ? (
            <span className="text-zinc-500 flex items-center gap-1 shrink-0">
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              <span className="hidden sm:inline">正在保存…</span>
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium shrink-0">
              <Check className="w-3 h-3 text-emerald-500 shrink-0" />
              <span className="hidden sm:inline">已存盘</span>
            </span>
          )}
        </div>
        )}

        {/* 专注模式快捷开关 */}
        {currentProject && (
        <Tooltip content={isZenMode ? "退出专注模式 (⌘\\)" : "开启沉浸专注模式 (⌘\\)"} shortcut="⌘\" side="top">
          <button
            type="button"
            aria-label={isZenMode ? "退出专注" : "专注模式"}
            onClick={toggleZenMode}
            className={`h-5 px-1.5 rounded-md text-[11px] flex items-center gap-1 shrink-0 ${
              isZenMode
                ? 'bg-[var(--fill-secondary)] text-[var(--label)]'
                : 'hover:bg-[var(--fill-tertiary)]'
            }`}
          >
            {isZenMode ? <Minimize2 className="w-3 h-3 shrink-0" /> : <Maximize2 className="w-3 h-3 shrink-0" />}
            <span className="hidden lg:inline">{isZenMode ? '退出专注' : '专注模式'}</span>
          </button>
        </Tooltip>
        )}

        {/* 伴写面板切换开关 */}
        {currentProject && (
        <Tooltip content={isRightSidebarOpen ? "收起助手面板" : "展开助手面板"} shortcut="⌘+Shift+R" side="top">
          <button
            type="button"
            aria-label={isRightSidebarOpen ? "收起助手" : "展开助手"}
            onClick={toggleRightSidebar}
            className={`h-5 px-1.5 rounded-md flex items-center gap-1 shrink-0 ${
              isRightSidebarOpen
                ? 'bg-[var(--fill-secondary)] text-[var(--label)]'
                : 'hover:bg-[var(--fill-tertiary)]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span>助手</span>
          </button>
        </Tooltip>
        )}

        {/* 全局命令面板唤出入口 */}
        <Tooltip content="唤出快捷命令面板 (⌘K)" shortcut="⌘K" side="top">
          <button
            type="button"
            aria-label="搜索命令"
            onClick={toggleCommandPalette}
            className="h-5 w-5 rounded-md inline-flex items-center justify-center hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)] shrink-0"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
          </button>
        </Tooltip>

        {/* 快捷设置 */}
        <Tooltip content="系统与模型密钥设置" side="top">
          <button
            type="button"
            aria-label="密钥与排版设置"
            onClick={() => setIsSettingsOpen(true)}
            className="h-5 w-5 rounded-md inline-flex items-center justify-center hover:bg-[var(--fill-tertiary)] hover:text-[var(--label)] shrink-0"
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
          </button>
        </Tooltip>
      </div>
    </footer>
  );
};

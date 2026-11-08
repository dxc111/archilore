// ============================================================================
// Archilore — 底部状态栏组件 (StatusBar - Refactoring UI 静心极简版)
// 保持底部视野宁静：仅呈现当前章节信息、今日进度与必要状态
// ============================================================================

import React, { useState } from 'react';
import {
  Target,
  Check,
  Loader2,
  Maximize2,
  Minimize2,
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
  const { activeNode } = useOutlineStore();
  const { isSaving, saveError, todayWordCount, dailyTarget } = useEditorStore();
  const {
    isZenMode,
    toggleZenMode,
    toggleCommandPalette,
  } = useUIStore();

  const [isGoalPopoverOpen, setIsGoalPopoverOpen] = useState(false);

  const target = dailyTarget || 4000;

  return (
    <footer className="h-8 border-t border-[var(--separator)] bg-[var(--sidebar)] px-3 text-[11px] text-[var(--label-tertiary)] flex items-center justify-between select-none z-20 shrink-0 relative">
      {/* 左侧：侧边栏展开 + 当前作品与章节路径 */}
      <div className="flex items-center gap-2 min-w-0 shrink whitespace-nowrap">
        {currentProject && (
          <span className="truncate max-w-[100px] md:max-w-[140px] text-[var(--label-secondary)]">
            {currentProject.name}
          </span>
        )}

        {activeNode && (
          <>
            <ChevronRight className="w-3 h-3 text-[var(--label-tertiary)] shrink-0" />
            <span className="truncate max-w-[100px] md:max-w-[180px] text-[var(--label-secondary)]">
              {activeNode.title}
            </span>
          </>
        )}
      </div>

      {/* 中间：今日目标字数进度 */}
      <div className="relative flex items-center gap-2.5 shrink-0 whitespace-nowrap">
        {currentProject && (
        <>
        <Tooltip content="调整今日目标" side="top">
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
          </button>
        </Tooltip>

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
            <span className="text-[var(--warning-ink)] flex items-center gap-1 font-medium shrink-0">
              <span>尚未写入磁盘</span>
            </span>
          ) : isSaving ? (
            <span className="flex items-center gap-1 shrink-0">
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              <span className="hidden sm:inline">正在保存…</span>
            </span>
          ) : (
            <span className="flex items-center gap-1 shrink-0">
              <Check className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">已保存</span>
            </span>
          )}
        </div>
        )}

        {/* 专注模式快捷开关 */}
        {currentProject && (
        <Tooltip content={isZenMode ? "退出专注模式" : "专注模式"} shortcut="⌘\" side="top">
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

        {/* 全局命令面板唤出入口 */}
        <Tooltip content="搜索与命令" shortcut="⌘K" side="top">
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
        <Tooltip content="设置" side="top">
          <button
            type="button"
            aria-label="设置"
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

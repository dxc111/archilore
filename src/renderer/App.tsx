// ============================================================================
// ArchiLore — App 根工作台组件
// 三栏全模态创作工作流：大纲树 + TipTap 编辑器 + Pi Agent 面板
// ============================================================================

import React, { useEffect } from 'react';
import { useProjectStore } from './stores/project.store';
import { useOutlineStore } from './stores/outline.store';
import { useWorkspaceStore } from './stores/workspace.store';
import { useUIStore } from './stores/ui.store';
import { OutlineSidebar } from './components/outline/OutlineSidebar';
import { TipTapEditor } from './components/editor/TipTapEditor';
import { PiAgentPanel } from './components/agent/PiAgentPanel';
import { StoryWizardModal } from './components/wizard/StoryWizardModal';
import { WorkspaceModal } from './components/workspace/WorkspaceModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { CommandPalette } from './components/common/CommandPalette';
import { WorldGraphModal } from './components/graph/WorldGraphModal';
import { StatusBar } from './components/common/StatusBar';
import { WelcomeHub } from './components/welcome/WelcomeHub';
import { PanelResizer } from './components/common/PanelResizer';
import { Toaster } from 'sonner';

export default function App(): React.JSX.Element {
  const { currentProject, projects, fetchProjects, openProject } =
    useProjectStore();
  const { loadOutline } = useOutlineStore();
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    leftSidebarWidth,
    rightSidebarWidth,
    setLeftSidebarWidth,
    setRightSidebarWidth,
    isZenMode,
    paperMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
    handleWindowResize,
  } = useUIStore();

  useEffect(() => {
    useWorkspaceStore
      .getState()
      .fetchWorkspaces()
      .then(() => {
        const activeWs = useWorkspaceStore.getState().activeWorkspaceId;
        fetchProjects(activeWs).then(() => {
          const state = useProjectStore.getState();
          if (state.projects.length > 0) {
            const first = state.projects[0];
            openProject(first.id).then(() => {
              loadOutline(first.id);
            });
          }
        });
      });
  }, []);

  // 自适应窗口大小监听：小屏幕自适应收起面板
  useEffect(() => {
    const onResize = () => {
      handleWindowResize(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, [handleWindowResize]);

  // 全局快捷键监听: 专注模式 (Cmd+\), 侧边栏切换 (Cmd+Shift+L, Cmd+Shift+R)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const mod = isMac ? e.metaKey : e.ctrlKey;

      if (mod && e.key === '\\') {
        e.preventDefault();
        toggleZenMode();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        toggleLeftSidebar();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        toggleRightSidebar();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleZenMode, toggleLeftSidebar, toggleRightSidebar]);

  return (
    <div
      className={`flex flex-col h-screen w-screen overflow-hidden font-sans transition-colors duration-200 ${
        paperMode
          ? 'theme-paper bg-[#fbf8f1] text-[#2b2823]'
          : 'bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-gray-100'
      }`}
    >
      {/* 顶部主工作台三栏布局 */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* 1. 左侧栏：大纲树与作品档案 (支持鼠标拖拽调宽) */}
        <div
          style={{ width: isLeftSidebarOpen ? leftSidebarWidth : 0 }}
          className="h-full overflow-hidden flex-shrink-0 relative transition-[width] duration-75"
        >
          <OutlineSidebar />
        </div>

        {/* 拖拽调宽器：左侧栏 */}
        {isLeftSidebarOpen && (
          <PanelResizer
            side="left"
            currentWidth={leftSidebarWidth}
            minWidth={180}
            maxWidth={480}
            onResize={setLeftSidebarWidth}
            onReset={() => setLeftSidebarWidth(260)}
          />
        )}

        {/* 2. 中间主区域：TipTap 复合画布编辑器 或 筑界欢迎与创世中心 */}
        <main className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0">
          {currentProject ? <TipTapEditor /> : <WelcomeHub />}

          {/* 专注模式常驻悬浮退出药丸 (Zen Mode Exit Badge) */}
          {isZenMode && (
            <button
              onClick={toggleZenMode}
              className="absolute top-3 right-4 z-40 px-3 py-1.5 bg-gray-900/80 hover:bg-gray-900 text-white dark:bg-gray-800/90 dark:hover:bg-gray-800 text-xs font-medium rounded-full shadow-lg backdrop-blur-md transition flex items-center gap-1.5 animate-in fade-in slide-in-from-top-2"
              title="按 ⌘\ 或点击退出专注模式"
            >
              <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
              <span>退出专注模式 (⌘\)</span>
            </button>
          )}
        </main>

        {/* 拖拽调宽器：右侧栏 */}
        {isRightSidebarOpen && (
          <PanelResizer
            side="right"
            currentWidth={rightSidebarWidth}
            minWidth={260}
            maxWidth={600}
            onResize={setRightSidebarWidth}
            onReset={() => setRightSidebarWidth(340)}
          />
        )}

        {/* 3. 右侧栏：Pi Agent 伴写助手 (支持鼠标拖拽调宽，全局随身可用) */}
        <div
          style={{ width: isRightSidebarOpen ? rightSidebarWidth : 0 }}
          className="h-full overflow-hidden flex-shrink-0 relative transition-[width] duration-75"
        >
          <PiAgentPanel />
        </div>
      </div>

      {/* 底部常驻状态栏 */}
      <StatusBar />

      {/* 4. 浮层弹窗：一句话创世向导 */}
      <StoryWizardModal />

      {/* 4.5. 浮层弹窗：IP 宇宙与创世工作区管理 */}
      <WorkspaceModal />

      {/* 5. 浮层弹窗：BYOK 密钥配置 */}
      <SettingsModal />

      {/* 6. 浮层弹窗：全局快捷命令面板 (Cmd+K) */}
      <CommandPalette />

      {/* 7. 浮层弹窗：世界观与人物关系图谱画布 (ReactFlow) */}
      <WorldGraphModal />

      {/* 8. 顶级手势交互 Toast 系统 */}
      <Toaster position="top-center" richColors closeButton />
    </div>
  );
}

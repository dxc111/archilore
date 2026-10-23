// ============================================================================
// Archilore — App 根工作台组件
// 三栏全模态创作工作流：大纲树 + TipTap 编辑器 + Pi Agent 面板
// ============================================================================

import React, { useEffect } from 'react';
import { useProjectStore } from './stores/project.store';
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
import { PlotHooksKanban } from './components/hooks/PlotHooksKanban';
import { PacingCurveModal } from './components/pacing/PacingCurveModal';
import { BookBrandingModal } from './components/project/BookBrandingModal';
import { NewProjectModal } from './components/project/NewProjectModal';
import { RecycleBinModal } from './components/project/RecycleBinModal';
import { ImportTxtModal } from './components/project/ImportTxtModal';
import { CharacterModal } from './components/character/CharacterModal';
import { LocationModal } from './components/location/LocationModal';
import { EntityExtractorModal } from './components/agent/EntityExtractorModal';
import { NamingForgeModal } from './components/naming/NamingForgeModal';
import { StatusBar } from './components/common/StatusBar';
import { WelcomeHub } from './components/welcome/WelcomeHub';
import { PanelResizer } from './components/common/PanelResizer';
import { Toaster } from 'sonner';

export default function App(): React.JSX.Element {
  const { currentProject, fetchProjects } = useProjectStore();
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    leftSidebarWidth,
    rightSidebarWidth,
    setLeftSidebarWidth,
    setRightSidebarWidth,
    isZenMode,
    paperTheme,
    paperMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
    handleWindowResize,
  } = useUIStore();

  const rootThemeClass = {
    default: 'bg-[#FAFAFA] dark:bg-[#121214] text-zinc-900 dark:text-zinc-100',
    paper: 'theme-paper bg-[#fbf8f1] text-[#2b2823]',
    eyecare: 'theme-eyecare bg-[#eef5ee] text-[#203322]',
    night: 'theme-night dark bg-[#121214] text-[#e2e4e9]',
  }[paperTheme] || (paperMode ? 'theme-paper bg-[#fbf8f1] text-[#2b2823]' : 'bg-[#FAFAFA] dark:bg-[#121214] text-zinc-900 dark:text-zinc-100');

  // 同步暗色模式类至 document.documentElement 与 body，激活 Tailwind 全局 dark: 样式
  useEffect(() => {
    const isDark = paperTheme === 'night';
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
  }, [paperTheme]);

  useEffect(() => {
    useWorkspaceStore
      .getState()
      .fetchWorkspaces()
      .then(() => {
        const activeWs = useWorkspaceStore.getState().activeWorkspaceId;
        fetchProjects(activeWs);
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
      className={`flex flex-col h-screen w-screen overflow-hidden font-sans transition-colors duration-200 ${rootThemeClass}`}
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
            minWidth={200}
            maxWidth={480}
            onResize={setLeftSidebarWidth}
            onReset={() => setLeftSidebarWidth(280)}
          />
        )}

        {/* 2. 中间：创作主舞台 (包含编辑器与空白欢迎页) */}
        <main className="flex-1 h-full overflow-hidden flex flex-col relative min-w-0 bg-white dark:bg-[#18181B] shadow-xs">
          {currentProject ? (
            <TipTapEditor />
          ) : (
            <WelcomeHub />
          )}

          {/* 专注模式常驻悬浮退出药丸 (Zen Mode Exit Badge) */}
          {isZenMode && (
            <button
              onClick={toggleZenMode}
              className="absolute top-3 right-4 z-40 px-3 py-1 bg-white/90 hover:bg-white text-zinc-700 dark:bg-zinc-800/90 dark:hover:bg-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 text-xs font-medium rounded-full shadow-sm backdrop-blur-md transition flex items-center gap-1.5 cursor-pointer"
              title="按 ⌘\ 或点击退出专注模式"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#5671CB]" />
              <span>退出专注 (⌘\)</span>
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

      {/* 5. 浮层弹窗：BYOK 密钥配置与排版阅读 */}
      <SettingsModal />

      {/* 6. 浮层弹窗：全局快捷命令面板 (Cmd+K) */}
      <CommandPalette />

      {/* 7. 浮层弹窗：世界观与人物关系图谱画布 (ReactFlow) */}
      <WorldGraphModal />

      {/* 7.5. 浮层弹窗：伏笔暗线与埋坑填坑全生命周期看板 */}
      <PlotHooksKanban />

      {/* 7.6. 浮层弹窗：爽点心流波浪与节奏评估引擎 */}
      <PacingCurveModal />

      {/* 7.7. 浮层弹窗：作品档案与书名简介灵感工坊 */}
      <BookBrandingModal />

      {/* 7.8. 浮层弹窗：新建作品工坊 */}
      <NewProjectModal />

      {/* 7.9. 浮层弹窗：作品回收站 */}
      <RecycleBinModal />

      {/* 7.10. 浮层弹窗：导入已有作品 (TXT) */}
      <ImportTxtModal />

      {/* 7.11. 浮层弹窗：人物档案与设定工坊 */}
      <CharacterModal />

      {/* 7.12. 浮层弹窗：场景与地理空间工坊 */}
      <LocationModal />

      {/* 7.13. 浮层弹窗：正文实体智能提取工坊 */}
      <EntityExtractorModal />

      {/* 7.14. 浮层弹窗：宇宙万物灵感名录工坊 */}
      <NamingForgeModal />

      {/* 8. 顶级手势交互 Toast 系统 (置于右下角避免遮挡编辑视线) */}
      <Toaster position="bottom-right" richColors closeButton />
    </div>
  );
}

// ============================================================================
// Archilore — App 根工作台组件
// 三栏创作工作流：大纲树 + TipTap 编辑器 + 伴写面板
// ============================================================================

import React, { useEffect } from 'react';
import { useProjectStore } from './stores/project.store';
import { useSeriesStore } from './stores/series.store';
import { useUIStore } from './stores/ui.store';
import { usePlanStore } from './stores/plan.store';
import { OutlineSidebar } from './components/outline/OutlineSidebar';
import { TipTapEditor } from './components/editor/TipTapEditor';
import { PlanPage } from './components/plan/PlanPage';
import { AgentPanel } from './components/agent/AgentPanel';
import { StoryWizardModal } from './components/wizard/StoryWizardModal';
import { SeriesModal } from './components/series/SeriesModal';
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
import { ManuscriptSearchModal } from './components/editor/ManuscriptSearchModal';
import { OutlineBoardModal } from './components/outline/OutlineBoardModal';
import { ChapterSnapshotModal } from './components/editor/ChapterSnapshotModal';
import { StatusBar } from './components/common/StatusBar';
import { WelcomeHub } from './components/welcome/WelcomeHub';
import { PanelResizer } from './components/common/PanelResizer';
import { Toaster } from 'sonner';
import { useAppearance } from './appearance';

export default function App(): React.JSX.Element {
  useAppearance();
  const { currentProject, fetchProjects } = useProjectStore();
  const centerView = usePlanStore((s) => s.centerView);
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    leftSidebarWidth,
    rightSidebarWidth,
    setLeftSidebarWidth,
    setRightSidebarWidth,
    isZenMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
    handleWindowResize,
  } = useUIStore();

  useEffect(() => {
    void useSeriesStore.getState().fetchSeries();
    void fetchProjects();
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
        if (!useProjectStore.getState().currentProject) return;
        toggleZenMode();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        toggleLeftSidebar();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        toggleRightSidebar();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (!useProjectStore.getState().currentProject) return;
        useUIStore.getState().setIsManuscriptSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleZenMode, toggleLeftSidebar, toggleRightSidebar]);

  useEffect(() => {
    if (!currentProject && isZenMode) {
      useUIStore.getState().setZenMode(false);
    }
  }, [currentProject, isZenMode]);

  const showLeft = Boolean(currentProject) && isLeftSidebarOpen;
  const showRight = Boolean(currentProject) && isRightSidebarOpen;

  return (
    <div
      className="app-shell flex flex-col h-screen w-screen overflow-hidden font-sans bg-[var(--canvas)] text-[var(--label)]"
    >
      {/* 顶部主工作台三栏布局 */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* 1. 左侧栏：大纲树与作品档案 (支持鼠标拖拽调宽) */}
        <div
          inert={showLeft ? undefined : true}
          aria-hidden={showLeft ? undefined : true}
          style={{ width: showLeft ? leftSidebarWidth : 0 }}
          className="h-full overflow-hidden flex-shrink-0 relative transition-[width] duration-75"
        >
          <OutlineSidebar />
        </div>

        {/* 拖拽调宽器：左侧栏 */}
        {showLeft && (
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
        <main
          className={`flex-1 h-full overflow-hidden flex flex-col relative min-w-0 ${
            currentProject ? 'bg-[var(--content)]' : ''
          }`}
        >
          {currentProject ? (
            centerView === 'plan' ? <PlanPage /> : <TipTapEditor />
          ) : (
            <WelcomeHub />
          )}
        </main>

        {/* 拖拽调宽器：右侧栏 */}
        {showRight && (
          <PanelResizer
            side="right"
            currentWidth={rightSidebarWidth}
            minWidth={260}
            maxWidth={600}
            onResize={setRightSidebarWidth}
            onReset={() => setRightSidebarWidth(340)}
          />
        )}

        {/* 3. 右侧栏：伴写助手（支持鼠标拖拽调宽） */}
        <div
          inert={showRight ? undefined : true}
          aria-hidden={showRight ? undefined : true}
          style={{ width: showRight ? rightSidebarWidth : 0 }}
          className="h-full overflow-hidden flex-shrink-0 relative transition-[width] duration-75"
        >
          <AgentPanel />
        </div>
      </div>

      {/* 底部常驻状态栏 */}
      <StatusBar />

      {/* 4. 浮层弹窗：AI 构思新作品 */}
      <StoryWizardModal />

      {/* 4.5. 浮层弹窗：系列管理与导出文件夹 */}
      <SeriesModal />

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

      {/* 7.14. 浮层弹窗：起名 */}
      <NamingForgeModal />

      {/* 7.15. 浮层弹窗：全书查找与替换、细纲总览、章节历史版本 */}
      <ManuscriptSearchModal />
      <OutlineBoardModal />
      <ChapterSnapshotModal />

      {/* 8. 顶级手势交互 Toast 系统 (置于右下角避免遮挡编辑视线) */}
      <Toaster position="bottom-right" closeButton gap={8} />
    </div>
  );
}

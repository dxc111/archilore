// ============================================================================
// ArchiLore — App 根工作台组件
// 三栏全模态创作工作流：大纲树 + TipTap 编辑器 + Pi Agent 面板
// ============================================================================

import React, { useEffect } from 'react';
import { Building2, Sparkles } from 'lucide-react';
import { useProjectStore } from './stores/project.store';
import { useOutlineStore } from './stores/outline.store';
import { useUIStore } from './stores/ui.store';
import { OutlineSidebar } from './components/outline/OutlineSidebar';
import { TipTapEditor } from './components/editor/TipTapEditor';
import { PiAgentPanel } from './components/agent/PiAgentPanel';
import { StoryWizardModal } from './components/wizard/StoryWizardModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { CommandPalette } from './components/common/CommandPalette';
import { WorldGraphModal } from './components/graph/WorldGraphModal';
import { StatusBar } from './components/common/StatusBar';
import { Toaster } from 'sonner';

export default function App(): React.JSX.Element {
  const { currentProject, projects, fetchProjects, openProject, setIsWizardOpen } =
    useProjectStore();
  const { loadOutline } = useOutlineStore();
  const {
    isLeftSidebarOpen,
    isRightSidebarOpen,
    isZenMode,
    paperMode,
    toggleLeftSidebar,
    toggleRightSidebar,
    toggleZenMode,
    handleWindowResize,
  } = useUIStore();

  useEffect(() => {
    fetchProjects().then(() => {
      const state = useProjectStore.getState();
      if (state.projects.length > 0) {
        const first = state.projects[0];
        openProject(first.id).then(() => {
          loadOutline(first.id);
        });
      } else {
        // 如果没有项目，自动打开创世向导
        setIsWizardOpen(true);
      }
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
        {/* 1. 左侧栏：大纲树与项目切换 (流体平滑折叠容器) */}
        <div
          className={`h-full transition-all duration-300 ease-in-out overflow-hidden flex-shrink-0 ${
            isLeftSidebarOpen ? 'w-64 opacity-100' : 'w-0 opacity-0 pointer-events-none'
          }`}
        >
          <OutlineSidebar />
        </div>

        {/* 2. 中间主区域：TipTap 复合画布编辑器 */}
        <main className="flex-1 flex flex-col h-full overflow-hidden relative min-w-0">
          {currentProject ? (
            <TipTapEditor />
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 flex items-center justify-center text-sky-600 dark:text-sky-400 shadow-sm">
                <Building2 className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold">欢迎来到筑界 (ArchiLore)</h2>
              <p className="text-sm text-gray-500 max-w-md leading-relaxed">
                个人创作者的「全模态 IP 创世工坊」。以 Pi Agent 为微内核，开启你的跨媒介创作之旅。
              </p>
              <button
                onClick={() => setIsWizardOpen(true)}
                className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-xl shadow-lg shadow-sky-500/20 transition flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>一句话开始创世</span>
              </button>
            </div>
          )}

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

        {/* 3. 右侧栏：Pi Agent 伴写助手、世界观公理与设定审计 (流体平滑折叠容器) */}
        <div
          className={`h-full transition-all duration-300 ease-in-out overflow-hidden flex-shrink-0 ${
            isRightSidebarOpen ? 'w-80 opacity-100' : 'w-0 opacity-0 pointer-events-none'
          }`}
        >
          <PiAgentPanel />
        </div>
      </div>

      {/* 底部常驻状态栏 */}
      <StatusBar />

      {/* 4. 浮层弹窗：一句话创世向导 */}
      <StoryWizardModal />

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

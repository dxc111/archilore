// ============================================================================
// ArchiLore — App 根工作台组件
// 三栏全模态创作工作流：大纲树 + TipTap 编辑器 + Pi Agent 面板
// ============================================================================

import React, { useEffect } from 'react';
import { useProjectStore } from './stores/project.store';
import { useOutlineStore } from './stores/outline.store';
import { OutlineSidebar } from './components/outline/OutlineSidebar';
import { TipTapEditor } from './components/editor/TipTapEditor';
import { PiAgentPanel } from './components/agent/PiAgentPanel';
import { StoryWizardModal } from './components/wizard/StoryWizardModal';
import { SettingsModal } from './components/settings/SettingsModal';

export default function App(): React.JSX.Element {
  const { currentProject, projects, fetchProjects, openProject, setIsWizardOpen } =
    useProjectStore();
  const { loadOutline } = useOutlineStore();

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

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-100 dark:bg-gray-950 font-sans text-gray-900 dark:text-gray-100">
      {/* 1. 左侧栏：大纲树与项目切换 */}
      <OutlineSidebar />

      {/* 2. 中间主区域：TipTap 复合画布编辑器 */}
      <main className="flex-1 flex flex-col h-full overflow-hidden">
        {currentProject ? (
          <TipTapEditor />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="text-5xl">🏛️</div>
            <h2 className="text-2xl font-bold">欢迎来到筑界 (ArchiLore)</h2>
            <p className="text-sm text-gray-500 max-w-md leading-relaxed">
              个人创作者的「全模态 IP 创世工坊」。以 Pi Agent 为微内核，开启你的跨媒介创作之旅。
            </p>
            <button
              onClick={() => setIsWizardOpen(true)}
              className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-xl shadow-lg shadow-sky-500/20 transition flex items-center gap-2"
            >
              <span>✨</span> 一句话开始创世
            </button>
          </div>
        )}
      </main>

      {/* 3. 右侧栏：Pi Agent 伴写助手、世界观公理与设定审计 */}
      <PiAgentPanel />

      {/* 4. 浮层弹窗：一句话创世向导 */}
      <StoryWizardModal />

      {/* 5. 浮层弹窗：BYOK 密钥配置 */}
      <SettingsModal />
    </div>
  );
}

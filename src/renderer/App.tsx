// ============================================================================
// ArchiLore — App 根组件
// ============================================================================

import React from 'react';

/**
 * ArchiLore 应用根组件。
 * MVP 阶段将逐步添加：
 * - 项目列表 / 创建向导
 * - 大纲树侧边栏
 * - Block 编辑器主区域
 * - 角色/设定卡片面板
 * - Pi Agent 对话面板
 */
export default function App(): React.JSX.Element {
  return (
    <div className="flex h-screen w-screen overflow-hidden">
      {/* 侧边栏 - 大纲树 */}
      <aside className="w-64 border-r border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-800">
          <h1 className="text-lg font-bold">🏛 筑界</h1>
          <p className="text-xs text-gray-500 mt-1">ArchiLore v0.1.0</p>
        </div>
        <div className="flex-1 p-4 text-sm text-gray-400">
          {/* TODO: OutlineTree 组件 */}
          <p>大纲树将在此显示...</p>
        </div>
      </aside>

      {/* 主编辑区域 */}
      <main className="flex-1 flex flex-col">
        {/* 工具栏 */}
        <header className="h-12 border-b border-gray-200 dark:border-gray-800 flex items-center px-4 gap-2">
          <span className="text-sm text-gray-500">欢迎来到筑界 — 你的全模态 IP 创世工坊</span>
        </header>

        {/* 编辑器 */}
        <div className="flex-1 p-8 overflow-auto">
          {/* TODO: TipTap Editor 组件 */}
          <div className="max-w-3xl mx-auto">
            <h2 className="text-2xl font-bold mb-4">开始你的创作之旅</h2>
            <p className="text-gray-500 leading-relaxed">
              输入一句话描述你的故事脑洞，ArchiLore 将自动为你生成世界观、角色卡片和章节大纲。
            </p>
            <div className="mt-8 p-4 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm text-blue-700 dark:text-blue-300">
                💡 试试输入："蒸汽朋克机械侦探，调查雾夜连环失踪案"
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* 右侧面板 - 角色/设定/Agent */}
      <aside className="w-72 border-l border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 flex flex-col">
        <div className="p-4 border-b border-gray-200 dark:border-gray-800">
          <h2 className="text-sm font-semibold">🤖 Pi Agent</h2>
        </div>
        <div className="flex-1 p-4 text-sm text-gray-400">
          {/* TODO: Agent 对话面板 */}
          <p>Pi Agent 伴写助手将在此显示...</p>
        </div>
      </aside>
    </div>
  );
}

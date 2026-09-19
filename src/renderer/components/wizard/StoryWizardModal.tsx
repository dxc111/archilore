// ============================================================================
// ArchiLore — 创作向导弹窗 (Story Wizard)
// 一句话构思，Pi Agent 30秒解构世界观与大纲
// ============================================================================

import React, { useState } from 'react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';

export const StoryWizardModal: React.FC = () => {
  const { isWizardOpen, setIsWizardOpen, createProjectWithWizard } = useProjectStore();
  const { loadOutline } = useOutlineStore();

  const [prompt, setPrompt] = useState('蒸汽朋克机械侦探，调查雾夜连环失踪案');
  const [provider, setProvider] = useState('openai');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');

  if (!isWizardOpen) return null;

  const handleCreate = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setLoadingStep('Pi Agent 微内核正在解析脑洞意图...');

    const timer1 = setTimeout(() => {
      setLoadingStep('正在构建 L0 绝对法则公理与力量体系...');
    }, 3000);

    const timer2 = setTimeout(() => {
      setLoadingStep('正在雕琢主角人物卡片与生图视觉锚点...');
    }, 7000);

    const timer3 = setTimeout(() => {
      setLoadingStep('正在级联规划第一卷与前三章主线大纲...');
    }, 12000);

    try {
      const res = await createProjectWithWizard(prompt, provider);
      await loadOutline(res.projectId);
      setIsWizardOpen(false);
    } catch (err) {
      alert(`创世失败: ${err instanceof Error ? err.message : '请检查 API Key 配置'}`);
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      setLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden transition-all animate-in fade-in zoom-in-95 duration-200">
        <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <span>✨</span> 灵感创世向导 (Wizard)
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              一句话输入你的故事构思，Pi Agent 自动生成世界观、角色与大纲
            </p>
          </div>
          <button
            onClick={() => setIsWizardOpen(false)}
            disabled={loading}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
              故事脑洞 / 核心冲突
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={loading}
              placeholder="例如：赛博朋克九龙城寨里的机械和尚，追查仿生人灵魂觉醒事件..."
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-sky-500 focus:outline-none transition resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                AI 驱动模型 (BYOK)
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                disabled={loading}
                className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none"
              >
                <option value="openai">OpenAI (GPT-4o-mini)</option>
                <option value="google">Google (Gemini 2.5 Flash)</option>
                <option value="anthropic">Anthropic (Claude 3.5 Haiku)</option>
                <option value="deepseek">DeepSeek (Chat V3)</option>
                <option value="openrouter">OpenRouter (Multi-model)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
                作品体裁模版
              </label>
              <select
                disabled
                className="w-full px-3 py-2 text-xs bg-gray-100 dark:bg-gray-800 text-gray-500 border border-gray-200 dark:border-gray-700 rounded-lg"
              >
                <option>长篇小说 (Epic Novel)</option>
              </select>
            </div>
          </div>

          {loading && (
            <div className="p-3.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-xl flex items-center gap-3">
              <div className="w-4 h-4 border-2 border-sky-600 border-t-transparent rounded-full animate-spin flex-shrink-0" />
              <span className="text-xs text-sky-700 dark:text-sky-300 font-medium animate-pulse">
                {loadingStep}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setIsWizardOpen(false)}
            disabled={loading}
            className="px-4 py-2 text-xs font-medium text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-lg transition"
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleCreate}
            disabled={loading || !prompt.trim()}
            className="px-5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg shadow-sm transition flex items-center gap-1.5"
          >
            {loading ? '正在构筑世界...' : '⚡ 开始创世'}
          </button>
        </div>
      </div>
    </div>
  );
};

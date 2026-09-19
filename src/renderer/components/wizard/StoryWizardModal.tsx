// ============================================================================
// ArchiLore — 创作向导弹窗 (Story Wizard - Lucide + Motion 物理动画版)
// 一句话构思，Pi Agent 30秒解构世界观与大纲，具备平滑弹性进出过渡
// ============================================================================

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, X, AlertTriangle, AlertCircle, Zap, Loader2 } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { showToast } from '../../stores/toast.store';

export const StoryWizardModal: React.FC = () => {
  const { isWizardOpen, setIsWizardOpen, createProjectWithWizard, isSettingsOpen, setIsSettingsOpen } =
    useProjectStore();
  const { loadOutline } = useOutlineStore();

  const [prompt, setPrompt] = useState('蒸汽朋克机械侦探，调查雾夜连环失踪案');
  const [provider, setProvider] = useState('zai-coding-cn');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [providers, setProviders] = useState<Array<{ provider: string; hasKey: boolean; enabled: boolean }>>([]);

  // 快捷键 Escape 监听
  useEffect(() => {
    if (!isWizardOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        e.preventDefault();
        setIsWizardOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isWizardOpen, loading, setIsWizardOpen]);

  const refreshProviders = async () => {
    try {
      const list = await window.api.byok.getProviders();
      setProviders(list);
      const currentHasKey = list.find((p) => p.provider === provider)?.hasKey;
      if (!currentHasKey) {
        const available = list.find((p) => p.hasKey);
        if (available) {
          setProvider(available.provider);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (isWizardOpen) {
      refreshProviders();
      setErrorMessage('');
    }
  }, [isWizardOpen, isSettingsOpen]);

  const currentProviderInfo = providers.find((p) => p.provider === provider);
  const hasKey = currentProviderInfo?.hasKey ?? false;

  const handleCreate = async () => {
    if (!prompt.trim()) return;
    if (!hasKey) {
      setErrorMessage(`尚未配置 ${provider.toUpperCase()} 的 API Key，请点击下方按钮前往配置。`);
      return;
    }

    setLoading(true);
    setErrorMessage('');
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
      showToast('✨ 创世成功！已构建法则公理、在场角色与主线大纲', 'success');
      setIsWizardOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      setLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <AnimatePresence>
      {isWizardOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading) setIsWizardOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-sky-500" />
                  <span>灵感创世向导 (Wizard)</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  一句话输入你的故事构思，Pi Agent 自动生成世界观、角色与大纲
                </p>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                disabled={loading}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg transition"
              >
                <X className="w-4 h-4" />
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
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !loading) {
                      e.preventDefault();
                      handleCreate();
                    }
                  }}
                  disabled={loading}
                  placeholder="例如：赛博朋克九龙城寨里的机械和尚，追查仿生人灵魂觉醒事件... (⌘+Enter 快速生成)"
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-gray-800/60 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-sky-500 focus:outline-none transition resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400">
                      AI 驱动模型 (BYOK)
                    </label>
                    <span className={`text-[10px] flex items-center gap-1 ${hasKey ? 'text-emerald-500 font-medium' : 'text-amber-500 font-medium'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${hasKey ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                      {hasKey ? '已就绪' : '未配密钥'}
                    </span>
                  </div>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    disabled={loading}
                    className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:outline-none font-medium"
                  >
                    <option value="zai-coding-cn">智谱 GLM Coding Plan (GLM-5.3-Flash)</option>
                    <option value="openai">OpenAI (GPT-4o-mini)</option>
                    <option value="deepseek">DeepSeek (Chat V3)</option>
                    <option value="google">Google (Gemini 2.5 Flash)</option>
                    <option value="anthropic">Anthropic (Claude 3.5 Haiku)</option>
                    <option value="openrouter">OpenRouter (Multi-model)</option>
                    <option value="zai">Z.AI Coding (Global)</option>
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

              {!hasKey && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>未配置 <strong>{provider.toUpperCase()}</strong> API Key，需要配置后方可生成</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white font-medium rounded-lg shadow-xs transition"
                  >
                    前往配置
                  </button>
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <div className="font-semibold">创世未完成</div>
                    <div className="text-[11px] opacity-90 mt-0.5">{errorMessage}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px]"
                  >
                    检查配置
                  </button>
                </div>
              )}

              {loading && (
                <div className="p-3.5 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-xl flex items-center gap-3">
                  <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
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
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>正在构筑世界...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5" />
                    <span>开始创世 (⌘+Enter)</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

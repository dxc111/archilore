// ============================================================================
// ArchiLore — BYOK 凭据设置弹窗 (Settings Modal - Lucide + Motion 升级版)
// 安全硬件钥匙串存储，直连 LLM 官方端点，带弹性退出动画
// ============================================================================

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Key, Lock, Check, X, Shield, Cpu } from 'lucide-react';
import { useProjectStore } from '../../stores/project.store';
import { showToast } from '../../stores/toast.store';

export const SettingsModal: React.FC = () => {
  const { isSettingsOpen, setIsSettingsOpen } = useProjectStore();
  const [providers, setProviders] = useState<Array<{ provider: string; hasKey: boolean; enabled: boolean }>>([]);
  const [selectedProvider, setSelectedProvider] = useState('openai');
  const [inputKey, setInputKey] = useState('');
  const [savedStatus, setSavedStatus] = useState('');

  // 快捷键 Escape 监听
  useEffect(() => {
    if (!isSettingsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSettingsOpen, setIsSettingsOpen]);

  useEffect(() => {
    if (isSettingsOpen) {
      window.api.byok.getProviders().then(setProviders);
      setInputKey('');
      setSavedStatus('');
    }
  }, [isSettingsOpen]);

  const handleSaveKey = async () => {
    if (!inputKey.trim()) return;
    try {
      await window.api.byok.saveKey(selectedProvider, inputKey.trim());
      setSavedStatus('已加密保存在系统钥匙串 (Keychain/DPAPI)');
      showToast(`${selectedProvider.toUpperCase()} API Key 已加密存入本地硬件钥匙串`, 'success');
      setInputKey('');
      const updated = await window.api.byok.getProviders();
      setProviders(updated);
      setTimeout(() => setSavedStatus(''), 3000);
    } catch (err) {
      showToast(`保存失败: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  };

  return (
    <AnimatePresence>
      {isSettingsOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSettingsOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', duration: 0.22, bounce: 0.15 }}
            className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="p-5 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-500" />
                  <span>真·BYOK 密钥配置</span>
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  自备 API Key 直连厂商端点，系统原生加密，杜绝云端中转
                </p>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-lg transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* 已配置状态一览 */}
              <div className="grid grid-cols-2 gap-2">
                {['openai', 'google', 'anthropic', 'deepseek'].map((p) => {
                  const info = providers.find((item) => item.provider === p);
                  const has = info?.hasKey;
                  return (
                    <div
                      key={p}
                      className={`p-2 rounded-lg border flex items-center justify-between transition ${
                        has
                          ? 'bg-emerald-50/50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800'
                          : 'bg-gray-50 border-gray-200 dark:bg-gray-800/40 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Cpu className="w-3.5 h-3.5 text-gray-400" />
                        <span className="font-semibold uppercase text-[10px]">{p}</span>
                      </div>
                      <span
                        className={`text-[10px] font-medium flex items-center gap-1 ${
                          has ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'
                        }`}
                      >
                        {has ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>已就绪</span>
                          </>
                        ) : (
                          '未设置'
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                  选择模型厂商
                </label>
                <select
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500"
                >
                  <option value="openai">OpenAI (官方端点)</option>
                  <option value="google">Google Gemini (官方端点)</option>
                  <option value="anthropic">Anthropic (官方端点)</option>
                  <option value="deepseek">DeepSeek (官方端点)</option>
                  <option value="openrouter">OpenRouter</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                  输入 API Key (如 sk-...)
                </label>
                <div className="relative">
                  <input
                    type="password"
                    value={inputKey}
                    onChange={(e) => setInputKey(e.target.value)}
                    placeholder="粘贴你的 API Key..."
                    className="w-full pl-8 pr-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  <Lock className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                </div>
              </div>

              {savedStatus && (
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-center font-medium text-[11px] flex items-center justify-center gap-1.5 animate-in fade-in">
                  <Shield className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{savedStatus}</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800 flex justify-end gap-2">
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-200/60 dark:hover:bg-gray-700 rounded-lg transition"
              >
                完成
              </button>
              <button
                onClick={handleSaveKey}
                disabled={!inputKey.trim()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-50 rounded-lg shadow-sm transition flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>加密存储</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

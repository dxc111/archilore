// ============================================================================
// Archilore — 内置网文专属工具箱：「去 AI 味道」与白描动作化润色视窗 (DeAiModal.tsx)
// 治理 AI 机械套话、段末作文式升华、抽象形容词堆叠与均称长难句
// ============================================================================

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Eraser,
  Wand2,
  AlertTriangle,
  CheckCircle2,
  X,
  ArrowRight,
  ShieldAlert,
  Zap,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';
import { useDeAiStore } from '../../stores/de-ai.store';
import { useToastStore } from '../../stores/toast.store';
import { useProjectStore } from '../../stores/project.store';
import { useWorkspaceStore } from '../../stores/workspace.store';
import type { DeAiPolishStyle } from '@shared/types/index.js';
import { bookPov, povMismatchNote } from '@shared/manuscript-rules';
import { useDialog } from '../common/useDialog';

const STYLE_OPTIONS: Array<{
  id: DeAiPolishStyle;
  label: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'show_dont_tell',
    label: '白描动作化',
    badge: 'Show, Don\'t Tell',
    desc: '将抽象情绪转化为冷汗、瞳孔收缩、后槽牙咬紧与刀剑微颤等生理微动作',
  },
  {
    id: 'pacing_speedup',
    label: '网文短句提速',
    badge: '短促有力',
    desc: '打破匀称排比长句，按手机端阅读心流重构为 10~18 字冲击力短句',
  },
  {
    id: 'pure_de_ai',
    label: '纯净剔除套话',
    badge: '彻底除味',
    desc: '斩断段末作文式升华结语，剔除“嘴角勾起弧度”等机械表达并保留原意',
  },
];

export const DeAiModal: React.FC = () => {
  const {
    isModalOpen,
    isLinting,
    isRewriting,
    sourceText,
    selectedStyle,
    customInstruction,
    lintResult,
    rewriteResult,
    closeModal,
    setSelectedStyle,
    setCustomInstruction,
    runRewrite,
    applyAndClose,
  } = useDeAiStore();

  const { showToast } = useToastStore();
  const currentProject = useProjectStore((state) => state.currentProject);
  const workspaces = useWorkspaceStore((state) => state.workspaces);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const workspace = workspaces.find(
    (item) => item.id === (currentProject?.workspaceId || activeWorkspaceId)
  );
  const pov = bookPov(
    currentProject?.settings?.writingStyle?.pov,
    workspace?.settings?.writingStyle?.pov
  );
  const povNote = rewriteResult ? povMismatchNote(rewriteResult.polishedText, pov) : null;
  const [copied, setCopied] = useState(false);
  const dialogRef = useDialog(isModalOpen, closeModal);

  // 打开弹窗后自动触发一次快速润色
  useEffect(() => {
    if (isModalOpen && sourceText && !rewriteResult && !isRewriting) {
      runRewrite();
    }
  }, [isModalOpen, sourceText, rewriteResult, isRewriting, runRewrite]);

  if (!isModalOpen) return null;

  const handleCopyPolished = () => {
    if (!rewriteResult) return;
    navigator.clipboard.writeText(rewriteResult.polishedText);
    setCopied(true);
    showToast('已复制润色后文本到剪贴板', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      onClick={closeModal}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 select-none"
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="deai-dialog-title"
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        transition={{ duration: 0.2 }}
        onClick={(event) => event.stopPropagation()}
        className="bg-white dark:bg-[#141517] border border-zinc-200 dark:border-[#3F3F3F] rounded-3xl shadow-2xl w-full max-w-4xl h-[86vh] flex flex-col overflow-hidden overscroll-contain outline-none"
      >
        {/* 顶部标题栏 */}
        <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-[#3F3F3F] flex items-center justify-between bg-zinc-50/50 dark:bg-[#0A0B0B]/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#5671CB] text-white">
              <Eraser className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="deai-dialog-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  文字润色 · 去除套话与动作白描
                </h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full badge-subtle font-medium">
                  去套话
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                优化机械套话与段末升华，重构为画面感强烈的生理微动作与短句节奏
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="关闭"
            onClick={closeModal}
            className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#1c1d21] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 规则检视横幅 */}
        <div className="px-6 py-2.5 bg-zinc-50 dark:bg-[#0A0B0B]/90 border-b border-zinc-200/80 dark:border-[#3F3F3F] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#5671CB] shrink-0" />
            <span className="text-zinc-700 dark:text-zinc-300 font-medium">
              {lintResult ? lintResult.summary : '正在分析段落用词与句式结构...'}
            </span>
          </div>
          {lintResult && (
            <span className="text-[11px] px-2 py-0.5 rounded-lg badge-subtle font-mono shrink-0">
              套话指数: {lintResult.aiTasteScore}%
            </span>
          )}
        </div>

        {/* 风格切换栏 */}
        <div className="px-6 py-3 border-b border-zinc-200/80 dark:border-[#3F3F3F] bg-white dark:bg-[#141517]">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  setSelectedStyle(opt.id);
                  runRewrite(opt.id);
                }}
                className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                  selectedStyle === opt.id
                    ? 'border-[#5671CB] bg-[#5671CB]/8 dark:border-[#5671CB] dark:bg-[#5671CB]/15 ring-1 ring-[#5671CB]'
                    : 'border-zinc-200 dark:border-[#3F3F3F] hover:border-[#5671CB]/60 dark:hover:border-[#5671CB]/60'
                }`}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {opt.label}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-[#0A0B0B] text-zinc-600 dark:text-[#BBBEC8] font-medium font-mono">
                    {opt.badge}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-[#BBBEC8]/70 line-clamp-2">
                  {opt.desc}
                </p>
              </button>
            ))}
          </div>

          {/* 自定义微调指令输入 */}
          <div className="mt-3 flex items-center gap-2">
            <input
              type="text"
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              placeholder="可选额外润色指令，如：角色性格更冷峻、强化夜雨打在斗笠上的声音..."
              className="flex-1 px-3 py-1.5 text-xs bg-zinc-50 dark:bg-[#0A0B0B] border border-zinc-200 dark:border-[#3F3F3F] rounded-xl outline-none focus:ring-1 focus:ring-[#5671CB] focus:border-[#5671CB] text-zinc-800 dark:text-zinc-100"
              onKeyDown={(e) => e.key === 'Enter' && runRewrite()}
            />
            <button
              onClick={() => runRewrite()}
              disabled={isRewriting}
              className="px-3.5 py-1.5 rounded-lg btn-primary text-xs font-medium flex items-center gap-1.5 shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRewriting ? 'animate-spin' : ''}`} />
              <span>{isRewriting ? '润色中...' : '重新生成'}</span>
            </button>
          </div>
        </div>

        {/* 左右分栏 Diff 对比区 */}
        <div className="flex-1 min-h-0 grid grid-cols-2 divide-x divide-gray-100 dark:divide-gray-800 bg-gray-50/30 dark:bg-gray-950/20">
          {/* 左侧：待清洗原文 (包含检出的 AI 套话高亮) */}
          <div className="flex flex-col h-full overflow-hidden p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-gray-600 dark:text-gray-400">
                待润色片段原文
              </span>
              <span className="text-[11px] text-gray-400">
                {sourceText.length} 字
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-serif whitespace-pre-wrap">
              {sourceText}
            </div>

            {/* 检出的具体套话列表 */}
            {lintResult && lintResult.issues.length > 0 && (
              <div className="mt-3 p-2.5 rounded-xl bg-gray-100/70 dark:bg-gray-800/40 border border-gray-200/60 dark:border-gray-800 max-h-28 overflow-y-auto text-[11px] space-y-1">
                {lintResult.issues.map((issue) => (
                  <div key={issue.id} className="flex items-start gap-1.5 text-gray-600 dark:text-gray-300">
                    <span className="text-rose-500 font-bold shrink-0">⚠️ 【{issue.matchedText}】</span>
                    <span className="text-gray-500 dark:text-gray-400">{issue.explanation}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 右侧：去 AI 味白描版结果 */}
          <div className="flex flex-col h-full overflow-hidden p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>白描润色结果</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyPolished}
                  disabled={!rewriteResult}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition p-1"
                  title="复制结果"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                <span className="text-[11px] text-gray-400">
                  {rewriteResult ? `${rewriteResult.polishedText.length} 字` : ''}
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 bg-white dark:bg-gray-900 rounded-2xl border border-rose-200 dark:border-rose-950 text-xs text-gray-800 dark:text-gray-100 leading-relaxed font-serif whitespace-pre-wrap shadow-xs relative">
              {isRewriting ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/70 dark:bg-gray-900/70 backdrop-blur-2xs text-rose-600">
                  <Wand2 className="w-6 h-6 animate-spin text-rose-500" />
                  <span className="text-xs font-semibold">正在重构动作生理白描与节奏...</span>
                </div>
              ) : rewriteResult ? (
                rewriteResult.polishedText
              ) : (
                <span className="text-gray-400">点击下方按钮启动重构...</span>
              )}
            </div>

            {povNote && (
              <div className="mt-3 text-[11px] text-amber-700 dark:text-amber-300">
                {povNote}
              </div>
            )}
            {/* 修改要点总结 */}
            {rewriteResult && rewriteResult.changesSummary.length > 0 && (
              <div className="mt-3 p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-900/40 text-[11px] space-y-1">
                <span className="font-bold text-emerald-700 dark:text-emerald-300 block mb-0.5">
                  ✨ 润色重构要点：
                </span>
                {rewriteResult.changesSummary.map((c, i) => (
                  <div key={i} className="text-gray-600 dark:text-gray-300 flex items-start gap-1">
                    <span className="text-emerald-500 font-bold">•</span>
                    <span>{c}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 底部操作工具栏 */}
        <div className="px-6 py-3.5 border-t border-zinc-200/80 dark:border-[#3F3F3F] bg-white dark:bg-[#141517] flex items-center justify-between">
          <div className="text-xs text-zinc-400 dark:text-zinc-500">
            放弃后原段落不变。插入后才会进入正文。
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={closeModal}
              className="px-4 py-2 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-[#1c1d21] rounded-xl transition font-medium cursor-pointer"
            >
              放弃
            </button>
            <button
              onClick={applyAndClose}
              disabled={!rewriteResult || isRewriting}
              className="px-5 py-2 btn-primary text-xs rounded-xl font-bold flex items-center gap-1.5 shadow-xs transition disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>插入修订</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

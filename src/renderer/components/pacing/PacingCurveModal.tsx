// ============================================================================
// Archilore — 爽点波浪与网文情节心流评估视窗 (PacingCurveModal.tsx)
// 5 维心流：张力(Tension)、受压(Suppression)、爽感(Payoff)、回甘(Reward)、断章留钩(Hook)
// ============================================================================

import React, { useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Flame,
  ShieldAlert,
  Sparkles,
  Zap,
  Coffee,
  Fish,
  AlertTriangle,
  RefreshCw,
  X,
  ChevronRight,
  TrendingUp,
  Info,
  BookOpen,
} from 'lucide-react';
import { usePacingStore } from '../../stores/pacing.store';
import { useDialog } from '../common/useDialog';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import type {
  ChapterPacingMetric,
  PacingStage,
  PacingWarning,
} from '@shared/types/index.js';

const STAGE_CONFIG: Record<
  PacingStage,
  { label: string; bg: string; text: string; icon: any }
> = {
  buildup: {
    label: '铺垫蓄水',
    bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800',
    text: 'text-blue-600 dark:text-blue-400',
    icon: ShieldAlert,
  },
  climax: {
    label: '高潮爆发',
    bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
    text: 'text-amber-600 dark:text-amber-400',
    icon: Flame,
  },
  relief: {
    label: '回甘休整',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
    text: 'text-emerald-600 dark:text-emerald-400',
    icon: Coffee,
  },
  transitional: {
    label: '过渡衔接',
    bg: 'bg-gray-50 dark:bg-gray-800/40 border-gray-200 dark:border-gray-700',
    text: 'text-gray-600 dark:text-gray-400',
    icon: Activity,
  },
};

export const PacingCurveModal: React.FC = () => {
  const {
    report,
    isAnalyzing,
    isPacingModalOpen,
    selectedChapterMetric,
    selectedWarning,
    visibleCurves,
    setIsPacingModalOpen,
    setSelectedChapterMetric,
    setSelectedWarning,
    toggleCurve,
    analyzeProject,
  } = usePacingStore();

  const { currentProject } = useProjectStore();
  const { setActiveNodeId } = useOutlineStore();

  useEffect(() => {
    if (isPacingModalOpen && currentProject && !report) {
      analyzeProject(currentProject.id);
    }
  }, [isPacingModalOpen, currentProject, report, analyzeProject]);

  const metrics = useMemo(() => report?.chapterMetrics || [], [report]);

  // SVG 画布计算参数
  const width = 840;
  const height = 260;
  const paddingX = 40;
  const paddingY = 30;

  const getCoordinates = (index: number, value: number) => {
    if (metrics.length <= 1) {
      return { x: width / 2, y: height - paddingY - (value / 100) * (height - paddingY * 2) };
    }
    const x = paddingX + (index / (metrics.length - 1)) * (width - paddingX * 2);
    const y = height - paddingY - (value / 100) * (height - paddingY * 2);
    return { x, y };
  };

  const generateSvgPath = (getter: (m: ChapterPacingMetric) => number) => {
    if (metrics.length === 0) return '';
    const points = metrics.map((m, i) => getCoordinates(i, getter(m)));
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0.x + p1.x) / 2;
      path += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return path;
  };

  const flowAreaPath = useMemo(() => {
    if (metrics.length === 0) return '';
    const linePath = generateSvgPath((m) => m.flowScore);
    const lastX = getCoordinates(metrics.length - 1, 0).x;
    const firstX = getCoordinates(0, 0).x;
    const bottomY = height - paddingY;
    return `${linePath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;
  }, [metrics]);

  const closePacing = () => setIsPacingModalOpen(false);
  const dialogRef = useDialog(isPacingModalOpen, closePacing);

  if (!isPacingModalOpen) return null;

  return (
    <div
      onClick={closePacing}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 select-none"
    >
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pacing-dialog-title"
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        transition={{ duration: 0.2 }}
        onClick={(event) => event.stopPropagation()}
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden overscroll-contain outline-none"
      >
        {/* 顶部标题栏 */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-800/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="pacing-dialog-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  情节节奏
                </h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 font-semibold border border-amber-200 dark:border-amber-800">
                  心流曲线
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                评估情节张力、受压蓄势、高潮爆发与章末悬念，辅助把控章节阅读节奏
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => currentProject && analyzeProject(currentProject.id)}
              disabled={isAnalyzing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs font-medium text-gray-700 dark:text-gray-300 transition shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin text-amber-500' : ''}`} />
              <span>{isAnalyzing ? '分析中…' : '重新评估全书'}</span>
            </button>
            <button
              type="button"
              aria-label="关闭"
              onClick={closePacing}
              className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 主体滚动区 */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 预警告示横幅 */}
          {report && report.warnings.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>情节节奏建议 ({report.warnings.length} 处关注)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {report.warnings.map((w) => (
                  <div
                    key={w.id}
                    onClick={() => {
                      setSelectedWarning(w);
                      const matched = metrics.find((m) => w.chapterIds.includes(m.chapterId));
                      if (matched) setSelectedChapterMetric(matched);
                    }}
                    className={`p-3 rounded-2xl border cursor-pointer transition text-xs ${
                      selectedWarning?.id === w.id
                        ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30'
                        : 'border-gray-200 dark:border-gray-800 bg-gray-50/40 dark:bg-gray-800/30 hover:border-gray-300 dark:hover:border-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-gray-900 dark:text-gray-100">{w.title}</span>
                      <span className="text-[10px] text-gray-400">
                        {w.chapterTitles.slice(0, 2).join('、')}
                      </span>
                    </div>
                    <p className="text-gray-600 dark:text-gray-400 line-clamp-2 mb-1.5">{w.message}</p>
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                      💡 调优建议：{w.suggestion}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 曲线图与图例 */}
          <div className="bg-gray-50/80 dark:bg-gray-800/40 border border-gray-200/80 dark:border-gray-800 rounded-3xl p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                  全书情绪起伏折线
                </span>
                <span className="text-[11px] text-gray-400">
                  (点击节点可深潜诊断单章)
                </span>
              </div>

              {/* 曲线显示开关图例 */}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <button
                  onClick={() => toggleCurve('flow')}
                  className={`px-2 py-0.5 rounded-full border transition flex items-center gap-1.5 ${
                    visibleCurves.flow
                      ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'border-gray-200 dark:border-gray-700 text-gray-400 opacity-60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>综合心流波浪</span>
                </button>

                <button
                  onClick={() => toggleCurve('payoff')}
                  className={`px-2 py-0.5 rounded-full border transition flex items-center gap-1.5 ${
                    visibleCurves.payoff
                      ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 font-semibold'
                      : 'border-gray-200 dark:border-gray-700 text-gray-400 opacity-60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>爽感破局 (Payoff)</span>
                </button>

                <button
                  onClick={() => toggleCurve('tension')}
                  className={`px-2 py-0.5 rounded-full border transition flex items-center gap-1.5 ${
                    visibleCurves.tension
                      ? 'border-purple-400 bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 font-semibold'
                      : 'border-gray-200 dark:border-gray-700 text-gray-400 opacity-60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  <span>危险张力 (Tension)</span>
                </button>

                <button
                  onClick={() => toggleCurve('suppression')}
                  className={`px-2 py-0.5 rounded-full border transition flex items-center gap-1.5 ${
                    visibleCurves.suppression
                      ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-semibold'
                      : 'border-gray-200 dark:border-gray-700 text-gray-400 opacity-60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span>憋屈蓄水 (Suppression)</span>
                </button>

                <button
                  onClick={() => toggleCurve('hook')}
                  className={`px-2 py-0.5 rounded-full border transition flex items-center gap-1.5 ${
                    visibleCurves.hook
                      ? 'border-[#5671CB] bg-[#5671CB]/10 dark:bg-[#5671CB]/20 text-[#5671CB] dark:text-[#9cb1f7] font-semibold'
                      : 'border-zinc-200 dark:border-zinc-700 text-zinc-400 opacity-60'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-[#5671CB]" />
                  <span>章末留钩 (Hook)</span>
                </button>
              </div>
            </div>

            {/* SVG 可视化区域 */}
            <div className="w-full overflow-x-auto">
              <div className="relative min-w-[700px] h-[260px] bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 p-2">
                <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
                  <defs>
                    <linearGradient id="flowGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* 参考网格线与情绪区间 */}
                  <line
                    x1={paddingX}
                    y1={paddingY}
                    x2={width - paddingX}
                    y2={paddingY}
                    stroke="currentColor"
                    className="text-gray-200 dark:text-gray-800 stroke-dasharray-[4,4]"
                  />
                  <text x={paddingX - 6} y={paddingY + 4} textAnchor="end" className="text-[9px] fill-gray-400">
                    100 (爆破)
                  </text>

                  <line
                    x1={paddingX}
                    y1={height / 2}
                    x2={width - paddingX}
                    y2={height / 2}
                    stroke="currentColor"
                    className="text-gray-200 dark:text-gray-800 stroke-dasharray-[4,4]"
                  />
                  <text x={paddingX - 6} y={height / 2 + 4} textAnchor="end" className="text-[9px] fill-gray-400">
                    50 (均线)
                  </text>

                  <line
                    x1={paddingX}
                    y1={height - paddingY}
                    x2={width - paddingX}
                    y2={height - paddingY}
                    stroke="currentColor"
                    className="text-gray-200 dark:text-gray-800"
                  />
                  <text x={paddingX - 6} y={height - paddingY + 4} textAnchor="end" className="text-[9px] fill-gray-400">
                    0
                  </text>

                  {/* 综合心流渐变波浪 */}
                  {visibleCurves.flow && flowAreaPath && (
                    <path d={flowAreaPath} fill="url(#flowGradient)" />
                  )}

                  {/* 各分项曲线 */}
                  {visibleCurves.tension && (
                    <path
                      d={generateSvgPath((m) => m.tension)}
                      fill="none"
                      stroke="#a855f7"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  )}

                  {visibleCurves.suppression && (
                    <path
                      d={generateSvgPath((m) => m.suppression)}
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                      strokeLinecap="round"
                    />
                  )}

                  {visibleCurves.hook && (
                    <path
                      d={generateSvgPath((m) => m.hook)}
                      fill="none"
                      stroke="#0284c7"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  )}

                  {visibleCurves.payoff && (
                    <path
                      d={generateSvgPath((m) => m.payoff)}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}

                  {visibleCurves.flow && (
                    <path
                      d={generateSvgPath((m) => m.flowScore)}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  )}

                  {/* 节点锚点交互 */}
                  {metrics.map((m, i) => {
                    const pt = getCoordinates(i, m.flowScore);
                    const isSelected = selectedChapterMetric?.chapterId === m.chapterId;
                    return (
                      <g
                        key={m.chapterId}
                        className="cursor-pointer group"
                        onClick={() => setSelectedChapterMetric(m)}
                      >
                        {/* 竖向虚线引导线 */}
                        {isSelected && (
                          <line
                            x1={pt.x}
                            y1={paddingY}
                            x2={pt.x}
                            y2={height - paddingY}
                            stroke="#10b981"
                            strokeWidth="1.5"
                            strokeDasharray="3 3"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isSelected ? 6 : 4}
                          className={`transition-all ${
                            isSelected
                              ? 'fill-emerald-500 stroke-4 stroke-white dark:stroke-gray-900 shadow-lg'
                              : 'fill-white dark:fill-gray-900 stroke-2 stroke-emerald-500 group-hover:r-5'
                          }`}
                        />
                        {/* X 轴章节序号 */}
                        <text
                          x={pt.x}
                          y={height - paddingY + 16}
                          textAnchor="middle"
                          className={`text-[9px] font-medium transition ${
                            isSelected ? 'fill-emerald-600 font-bold' : 'fill-gray-400'
                          }`}
                        >
                          第{m.order}章
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          {/* 选中章节的 5 维心流全景透视卡片 */}
          {selectedChapterMetric ? (
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                    {selectedChapterMetric.order}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                        {selectedChapterMetric.chapterTitle}
                      </h3>
                      {(() => {
                        const s = STAGE_CONFIG[selectedChapterMetric.stage];
                        const Icon = s.icon;
                        return (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-medium border ${s.bg} ${s.text}`}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{s.label}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <p className="text-[11px] text-gray-400">
                      章节字数：{selectedChapterMetric.wordCount} 字 · 综合心流分：
                      <b className="text-emerald-600 dark:text-emerald-400 ml-1">
                        {selectedChapterMetric.flowScore}/100
                      </b>
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setActiveNodeId(selectedChapterMetric.chapterId);
                    setIsPacingModalOpen(false);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg btn-primary text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>跳转编辑器润色该章</span>
                </button>
              </div>

              {/* 5 维雷达进度条 */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/40">
                  <div className="flex justify-between text-[11px] font-semibold text-purple-700 dark:text-purple-300 mb-1">
                    <span>危险张力 (Tension)</span>
                    <span>{selectedChapterMetric.tension}</span>
                  </div>
                  <div className="h-1.5 w-full bg-purple-100 dark:bg-purple-900/60 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-500 rounded-full transition-all"
                      style={{ width: `${selectedChapterMetric.tension}%` }}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40">
                  <div className="flex justify-between text-[11px] font-semibold text-rose-700 dark:text-rose-300 mb-1">
                    <span>受压蓄水 (Suppression)</span>
                    <span>{selectedChapterMetric.suppression}</span>
                  </div>
                  <div className="h-1.5 w-full bg-rose-100 dark:bg-rose-900/60 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-rose-500 rounded-full transition-all"
                      style={{ width: `${selectedChapterMetric.suppression}%` }}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
                  <div className="flex justify-between text-[11px] font-semibold text-amber-700 dark:text-amber-300 mb-1">
                    <span>爽感破局 (Payoff)</span>
                    <span>{selectedChapterMetric.payoff}</span>
                  </div>
                  <div className="h-1.5 w-full bg-amber-100 dark:bg-amber-900/60 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all"
                      style={{ width: `${selectedChapterMetric.payoff}%` }}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                  <div className="flex justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mb-1">
                    <span>回甘清点 (Reward)</span>
                    <span>{selectedChapterMetric.reward}</span>
                  </div>
                  <div className="h-1.5 w-full bg-emerald-100 dark:bg-emerald-900/60 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all"
                      style={{ width: `${selectedChapterMetric.reward}%` }}
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[#5671CB]/5 dark:bg-[#5671CB]/15 border border-[#5671CB]/20 dark:border-[#5671CB]/30">
                  <div className="flex justify-between text-[11px] font-semibold text-[#5671CB] dark:text-[#9cb1f7] mb-1">
                    <span>章末留钩 (Hook)</span>
                    <span>{selectedChapterMetric.hook}</span>
                  </div>
                  <div className="h-1.5 w-full bg-[#5671CB]/20 dark:bg-[#5671CB]/30 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#5671CB] rounded-full transition-all"
                      style={{ width: `${selectedChapterMetric.hook}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* 关键爆点与诊断建议 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800">
                  <div className="font-bold text-gray-700 dark:text-gray-300 mb-1.5 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    <span>本章情节爆点标签</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedChapterMetric.keyEvents.map((e, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded-lg bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 text-[11px]"
                      >
                        {e}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-800/40 border border-gray-100 dark:border-gray-800">
                  <div className="font-bold text-gray-700 dark:text-gray-300 mb-1.5 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                    <span>心流调优处方</span>
                  </div>
                  <p className="text-gray-600 dark:text-gray-300 leading-relaxed text-[11px]">
                    {selectedChapterMetric.feedback}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-400 text-xs">
              点击上方图表节点即可查看具体章节的多维心流评分
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

// ============================================================================
// Archilore — 节奏分析 (PacingCurveModal.tsx)
// 按章估算五项：张力、压抑、释放、回落、章末悬念
// ============================================================================

import React, { useEffect, useMemo } from 'react';
import { RefreshCw, BookOpen } from 'lucide-react';
import { usePacingStore } from '../../stores/pacing.store';
import { useProjectStore } from '../../stores/project.store';
import { useOutlineStore } from '../../stores/outline.store';
import { Button, Dialog, SectionTitle, Tag } from '../ui';
import type { TagProps } from '../ui';
import type {
  ChapterPacingMetric,
  PacingStage,
} from '@shared/types/index.js';

const STAGE_CONFIG: Record<
  PacingStage,
  { label: string; tone: NonNullable<TagProps['tone']> }
> = {
  buildup: { label: '铺垫', tone: 'accent' },
  climax: { label: '高潮', tone: 'warning' },
  relief: { label: '舒缓', tone: 'success' },
  transitional: { label: '过渡', tone: 'neutral' },
};

/** 曲线配色：取自语义变量，暗色与稿纸主题自动跟随 */
const SERIES_COLOR = {
  flow: 'var(--success)',
  payoff: 'var(--warning)',
  tension: 'var(--story-ink)',
  suppression: 'var(--danger)',
  hook: 'var(--accent)',
  reward: 'var(--success)',
} as const;

type CurveKey = 'flow' | 'payoff' | 'tension' | 'suppression' | 'hook';

const LEGEND: { key: CurveKey; label: string }[] = [
  { key: 'flow', label: '综合' },
  { key: 'tension', label: '张力' },
  { key: 'suppression', label: '压抑' },
  { key: 'payoff', label: '释放' },
  { key: 'hook', label: '章末悬念' },
];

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

  if (!isPacingModalOpen) return null;

  const axisLabelClass = 'fill-[var(--label-tertiary)] text-[11px] tabular-nums';

  return (
    <Dialog
      open
      onClose={closePacing}
      size="xl"
      className="h-[88vh] select-none overscroll-contain"
      bodyClassName="space-y-10"
      title="节奏分析"
      description="按章估算张力、压抑、释放和章末悬念，修改时作参考。"
      headerExtra={
        <Button
          variant="secondary"
          size="sm"
          className="mr-2"
          onClick={() => currentProject && analyzeProject(currentProject.id)}
          disabled={isAnalyzing}
        >
          <RefreshCw className={isAnalyzing ? 'animate-spin' : ''} />
          <span>{isAnalyzing ? '正在分析…' : '重新分析'}</span>
        </Button>
      }
    >
      {/* 需要留意的地方 */}
      {report && report.warnings.length > 0 && (
        <section className="space-y-4">
          <SectionTitle as="h3" aside={`${report.warnings.length} 处`}>需要留意</SectionTitle>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.warnings.map((w) => (
              <div
                key={w.id}
                onClick={() => {
                  setSelectedWarning(w);
                  const matched = metrics.find((m) => w.chapterIds.includes(m.chapterId));
                  if (matched) setSelectedChapterMetric(matched);
                }}
                className={`ui-card ui-card--flat ui-card--interactive ${selectedWarning?.id === w.id ? 'is-selected' : ''}`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-semibold text-[var(--label)]">{w.title}</span>
                  <span className="shrink-0 text-[11px] text-[var(--label-tertiary)]">
                    {w.chapterTitles.slice(0, 2).join('、')}
                  </span>
                </div>
                <p className="mb-2 line-clamp-2 text-[12px] leading-relaxed text-[var(--label-secondary)]">{w.message}</p>
                <p className="text-[12px] leading-relaxed text-[var(--label-secondary)]">
                  建议：{w.suggestion}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 曲线图与图例 */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SectionTitle as="h3" plain aside="点圆点查看单章">
            各章节奏
          </SectionTitle>

          {/* 曲线显示开关图例 */}
          <div className="flex flex-wrap items-center gap-1">
            {LEGEND.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={visibleCurves[key]}
                onClick={() => toggleCurve(key)}
                className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11px] transition-colors ${
                  visibleCurves[key]
                    ? 'bg-[var(--fill-tertiary)] font-medium text-[var(--label)]'
                    : 'text-[var(--label-tertiary)] opacity-60 hover:bg-[var(--fill-quaternary)]'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: SERIES_COLOR[key] }} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* SVG 可视化区域 */}
        <div className="w-full overflow-x-auto">
          <div className="relative h-[260px] min-w-[700px] rounded-lg bg-[var(--fill-quaternary)] p-2">
            <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full overflow-visible">
              {/* 参考网格线 */}
              <line
                x1={paddingX}
                y1={paddingY}
                x2={width - paddingX}
                y2={paddingY}
                stroke="currentColor"
                strokeDasharray="4 4"
                className="text-[var(--separator)]"
              />
              <text x={paddingX - 6} y={paddingY + 4} textAnchor="end" className={axisLabelClass}>
                100
              </text>

              <line
                x1={paddingX}
                y1={height / 2}
                x2={width - paddingX}
                y2={height / 2}
                stroke="currentColor"
                strokeDasharray="4 4"
                className="text-[var(--separator)]"
              />
              <text x={paddingX - 6} y={height / 2 + 4} textAnchor="end" className={axisLabelClass}>
                50
              </text>

              <line
                x1={paddingX}
                y1={height - paddingY}
                x2={width - paddingX}
                y2={height - paddingY}
                stroke="currentColor"
                className="text-[var(--separator)]"
              />
              <text x={paddingX - 6} y={height - paddingY + 4} textAnchor="end" className={axisLabelClass}>
                0
              </text>

              {/* 综合分数下方的浅色面积 */}
              {visibleCurves.flow && flowAreaPath && (
                <path d={flowAreaPath} style={{ fill: SERIES_COLOR.flow, fillOpacity: 0.08 }} />
              )}

              {/* 各分项曲线 */}
              {visibleCurves.tension && (
                <path
                  d={generateSvgPath((m) => m.tension)}
                  fill="none"
                  style={{ stroke: SERIES_COLOR.tension }}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}

              {visibleCurves.suppression && (
                <path
                  d={generateSvgPath((m) => m.suppression)}
                  fill="none"
                  style={{ stroke: SERIES_COLOR.suppression }}
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                />
              )}

              {visibleCurves.hook && (
                <path
                  d={generateSvgPath((m) => m.hook)}
                  fill="none"
                  style={{ stroke: SERIES_COLOR.hook }}
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}

              {visibleCurves.payoff && (
                <path
                  d={generateSvgPath((m) => m.payoff)}
                  fill="none"
                  style={{ stroke: SERIES_COLOR.payoff }}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}

              {visibleCurves.flow && (
                <path
                  d={generateSvgPath((m) => m.flowScore)}
                  fill="none"
                  style={{ stroke: SERIES_COLOR.flow }}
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
                    className="cursor-pointer"
                    onClick={() => setSelectedChapterMetric(m)}
                  >
                    {/* 竖向虚线引导线 */}
                    {isSelected && (
                      <line
                        x1={pt.x}
                        y1={paddingY}
                        x2={pt.x}
                        y2={height - paddingY}
                        style={{ stroke: SERIES_COLOR.flow }}
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 6 : 4}
                      strokeWidth={2}
                      className="transition-all"
                      style={
                        isSelected
                          ? { fill: SERIES_COLOR.flow, stroke: 'var(--surface)' }
                          : { fill: 'var(--surface)', stroke: SERIES_COLOR.flow }
                      }
                    />
                    {/* X 轴章节序号 */}
                    <text
                      x={pt.x}
                      y={height - paddingY + 16}
                      textAnchor="middle"
                      className={`text-[11px] transition ${
                        isSelected ? 'fill-[var(--success-ink)] font-semibold' : 'fill-[var(--label-tertiary)] font-medium'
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
      </section>

      {/* 选中章节的五项分数 */}
      {selectedChapterMetric ? (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[var(--fill-tertiary)] font-display text-sm font-semibold tabular-nums text-[var(--label)]">
                {selectedChapterMetric.order}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-[15px] font-semibold text-[var(--label)]">
                    {selectedChapterMetric.chapterTitle}
                  </h3>
                  <Tag tone={STAGE_CONFIG[selectedChapterMetric.stage].tone}>
                    {STAGE_CONFIG[selectedChapterMetric.stage].label}
                  </Tag>
                </div>
                <p className="mt-0.5 text-[11px] tabular-nums text-[var(--label-tertiary)]">
                  {selectedChapterMetric.wordCount.toLocaleString('zh-CN')} 字 · 综合
                  <b className="ml-1 font-semibold text-[var(--label-secondary)]">
                    {selectedChapterMetric.flowScore}/100
                  </b>
                </p>
              </div>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setActiveNodeId(selectedChapterMetric.chapterId);
                setIsPacingModalOpen(false);
              }}
            >
              <BookOpen />
              <span>打开这一章</span>
            </Button>
          </div>

          {/* 五项分数 */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            {([
              { label: '张力', value: selectedChapterMetric.tension, color: SERIES_COLOR.tension },
              { label: '压抑', value: selectedChapterMetric.suppression, color: SERIES_COLOR.suppression },
              { label: '释放', value: selectedChapterMetric.payoff, color: SERIES_COLOR.payoff },
              { label: '回落', value: selectedChapterMetric.reward, color: SERIES_COLOR.reward },
              { label: '章末悬念', value: selectedChapterMetric.hook, color: SERIES_COLOR.hook },
            ]).map((dim) => (
              <div key={dim.label} className="ui-card ui-card--flat">
                <div className="mb-2 flex justify-between gap-2 text-[11px] font-medium text-[var(--label-secondary)]">
                  <span>{dim.label}</span>
                  <span className="tabular-nums text-[var(--label)]">{dim.value}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--fill-secondary)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${dim.value}%`, background: dim.color }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* 本章事件与建议 */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="ui-card ui-card--flat">
              <div className="mb-2.5 text-[12px] font-semibold text-[var(--label-secondary)]">
                本章事件
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedChapterMetric.keyEvents.map((e, idx) => (
                  <Tag key={idx}>{e}</Tag>
                ))}
              </div>
            </div>

            <div className="ui-card ui-card--flat">
              <div className="mb-2.5 text-[12px] font-semibold text-[var(--label-secondary)]">
                建议
              </div>
              <p className="text-[12px] leading-relaxed text-[var(--label-secondary)]">
                {selectedChapterMetric.feedback}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <p className="py-12 text-center text-[12px] text-[var(--label-tertiary)]">
          点曲线上的圆点，查看这一章的各项分数。
        </p>
      )}
    </Dialog>
  );
};

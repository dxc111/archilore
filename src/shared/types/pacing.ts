// ============================================================================
// Archilore — 爽点波浪与情节心流评估类型定义 (pacing.ts)
// 5 维心流控制论：张力(Tension)、受压(Suppression)、爽感(Payoff)、回甘(Reward)、断章钩(Hook)
// ============================================================================

export type PacingStage = 'buildup' | 'climax' | 'relief' | 'transitional';

export interface ChapterPacingMetric {
  chapterId: string;
  chapterTitle: string;
  order: number;
  wordCount: number;
  tension: number;       // 0~100 张力指数（危险度/迫切性）
  suppression: number;   // 0~100 受压指数（主角憋屈/处境被动/信息闭塞）
  payoff: number;        // 0~100 爽感指数（底牌掀开/打脸逆袭/破局快感）
  reward: number;        // 0~100 回甘指数（利益清点/境界稳固/声望提升）
  hook: number;          // 0~100 断章留钩（章末悬念/追读诱饵强度）
  flowScore: number;     // 0~100 综合心流得分 (加权计算)
  stage: PacingStage;    // 铺垫/高潮/回甘/过渡
  keyEvents: string[];   // 本章关键情节爆点/事件
  feedback: string;      // 针对本章心流的诊断反馈与调优建议
}

export type WarningType = 'suffocation' | 'fatigue' | 'weak_hook' | 'flat';

export interface PacingWarning {
  id: string;
  type: WarningType;
  severity: 'warning' | 'danger' | 'tip';
  title: string;
  chapterIds: string[];
  chapterTitles: string[];
  message: string;
  suggestion: string;
}

export interface PacingAnalysisReport {
  projectId: string;
  generatedAt: number;
  chapterMetrics: ChapterPacingMetric[];
  warnings: PacingWarning[];
  overallAvgTension: number;
  overallAvgPayoff: number;
  overallAvgHook: number;
  summary: string;
}

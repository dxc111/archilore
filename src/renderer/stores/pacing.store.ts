// ============================================================================
// Archilore — Zustand Store: 节奏分析 (pacing.store.ts)
// ============================================================================

import { create } from 'zustand';
import type {
  ChapterPacingMetric,
  PacingAnalysisReport,
  PacingWarning,
} from '@shared/types/index.js';
import { showError } from './toast.store';

interface VisibleCurves {
  flow: boolean;        // 综合节奏
  payoff: boolean;      // 释放
  tension: boolean;     // 张力
  suppression: boolean; // 压抑
  hook: boolean;        // 章末悬念
}

interface PacingState {
  report: PacingAnalysisReport | null;
  isAnalyzing: boolean;
  isPacingModalOpen: boolean;
  selectedChapterMetric: ChapterPacingMetric | null;
  selectedWarning: PacingWarning | null;
  visibleCurves: VisibleCurves;

  setIsPacingModalOpen: (open: boolean) => void;
  setSelectedChapterMetric: (metric: ChapterPacingMetric | null) => void;
  setSelectedWarning: (warning: PacingWarning | null) => void;
  toggleCurve: (key: keyof VisibleCurves) => void;
  analyzeProject: (projectId: string) => Promise<void>;
  evaluateChapter: (
    chapterId: string,
    chapterTitle: string,
    order: number,
    text: string
  ) => Promise<ChapterPacingMetric | null>;
}

export const usePacingStore = create<PacingState>((set, get) => ({
  report: null,
  isAnalyzing: false,
  isPacingModalOpen: false,
  selectedChapterMetric: null,
  selectedWarning: null,
  visibleCurves: {
    flow: true,
    payoff: true,
    tension: true,
    suppression: true,
    hook: true,
  },

  setIsPacingModalOpen: (open: boolean) => set({ isPacingModalOpen: open }),

  setSelectedChapterMetric: (metric: ChapterPacingMetric | null) =>
    set({ selectedChapterMetric: metric }),

  setSelectedWarning: (warning: PacingWarning | null) =>
    set({ selectedWarning: warning }),

  toggleCurve: (key: keyof VisibleCurves) => {
    set((state) => ({
      visibleCurves: {
        ...state.visibleCurves,
        [key]: !state.visibleCurves[key],
      },
    }));
  },

  analyzeProject: async (projectId: string) => {
    set({ isAnalyzing: true });
    try {
      const report = await window.api.pacing.analyzeProject(projectId);
      set({
        report,
        selectedChapterMetric: report.chapterMetrics[0] || null,
        selectedWarning: report.warnings[0] || null,
      });
    } catch (err) {
      console.error('Failed to analyze project pacing:', err);
      showError('分析节奏', err);
    } finally {
      set({ isAnalyzing: false });
    }
  },

  evaluateChapter: async (
    chapterId: string,
    chapterTitle: string,
    order: number,
    text: string
  ) => {
    try {
      const metric = await window.api.pacing.evaluateChapter({
        chapterId,
        chapterTitle,
        order,
        text,
      });
      return metric;
    } catch (err) {
      console.error('Failed to evaluate chapter pacing:', err);
      return null;
    }
  },
}));

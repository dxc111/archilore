// ============================================================================
// Archilore — Zustand Store: 去 AI 味道与动作化白描润色 (de-ai.store.ts)
// ============================================================================

import { create } from 'zustand';
import type {
  DeAiLintResult,
  DeAiRewriteResult,
  DeAiPolishStyle,
} from '@shared/types/index.js';

interface DeAiState {
  isModalOpen: boolean;
  isLinting: boolean;
  isRewriting: boolean;
  sourceText: string;
  projectId: string;
  selectedStyle: DeAiPolishStyle;
  customInstruction: string;
  lintResult: DeAiLintResult | null;
  rewriteResult: DeAiRewriteResult | null;
  applyCallback: ((newText: string) => void) | null;

  openModal: (
    projectId: string,
    text: string,
    onApply?: (newText: string) => void
  ) => Promise<void>;
  closeModal: () => void;
  setSelectedStyle: (style: DeAiPolishStyle) => void;
  setCustomInstruction: (text: string) => void;
  runLint: (text: string) => Promise<void>;
  runRewrite: (styleOverride?: DeAiPolishStyle) => Promise<void>;
  applyAndClose: () => void;
}

export const useDeAiStore = create<DeAiState>((set, get) => ({
  isModalOpen: false,
  isLinting: false,
  isRewriting: false,
  sourceText: '',
  projectId: '',
  selectedStyle: 'show_dont_tell',
  customInstruction: '',
  lintResult: null,
  rewriteResult: null,
  applyCallback: null,

  openModal: async (projectId: string, text: string, onApply) => {
    set({
      isModalOpen: true,
      sourceText: text,
      projectId,
      applyCallback: onApply || null,
      rewriteResult: null,
      lintResult: null,
    });
    // 立即执行极速本地规则扫描
    await get().runLint(text);
  },

  closeModal: () => {
    set({ isModalOpen: false, rewriteResult: null, lintResult: null });
  },

  setSelectedStyle: (style: DeAiPolishStyle) => set({ selectedStyle: style }),

  setCustomInstruction: (customInstruction: string) => set({ customInstruction }),

  runLint: async (text: string) => {
    set({ isLinting: true });
    try {
      const lintResult = await window.api.deAi.lint(text);
      set({ lintResult });
    } catch (err) {
      console.error('Failed to lint text for AI taste:', err);
    } finally {
      set({ isLinting: false });
    }
  },

  runRewrite: async (styleOverride?: DeAiPolishStyle) => {
    const { projectId, sourceText, selectedStyle, customInstruction } = get();
    if (!sourceText.trim()) return;

    const style = styleOverride || selectedStyle;
    set({ isRewriting: true });
    try {
      const rewriteResult = await window.api.deAi.rewrite({
        projectId,
        text: sourceText,
        style,
        customInstruction: customInstruction.trim() || undefined,
      });
      set({ rewriteResult });
    } catch (err) {
      console.error('Failed to rewrite de-ai text:', err);
    } finally {
      set({ isRewriting: false });
    }
  },

  applyAndClose: () => {
    const { rewriteResult, applyCallback, closeModal } = get();
    if (rewriteResult && applyCallback) {
      applyCallback(rewriteResult.polishedText);
    }
    closeModal();
  },
}));

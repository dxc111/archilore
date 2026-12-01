// ============================================================================
// Archilore — Zustand Store: UI Layout, Zen Mode & Typography Preferences
// 侧边栏折叠、专注模式 (Zen Mode) 与编辑器排版偏好（支持持久化）
// ============================================================================

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AccentTheme } from '../appearance';

export type LiteraryFontFamily = 'serif' | 'sans' | 'kaiti' | 'fangsong';
export type PaperTheme = 'default' | 'paper' | 'eyecare' | 'night';
export type EditorMaxWidth = 'compact' | 'standard' | 'wide' | 'full';
export type AgentPanelTab = 'chat' | 'axioms' | 'characters' | 'locations' | 'entries' | 'audit';

interface UIState {
  isLeftSidebarOpen: boolean;
  isRightSidebarOpen: boolean;
  isZenMode: boolean;
  savedLeftState: boolean;
  savedRightState: boolean;

  // 伴写面板当前激活 Tab 与快速切换
  agentActiveTab: AgentPanelTab;
  setAgentActiveTab: (tab: AgentPanelTab) => void;
  openAgentWithTab: (tab: AgentPanelTab) => void;

  // 字体与阅读排版偏好 (持久化)
  fontFamily: LiteraryFontFamily;
  fontSize: number;
  lineHeight: number;
  firstLineIndent: boolean;
  paperTheme: PaperTheme;
  accentTheme: AccentTheme;
  setAccentTheme: (theme: AccentTheme) => void;
  typewriterMode: boolean;
  focusMode: boolean;
  editorMaxWidth: EditorMaxWidth;
  isChapterOutlineOpen: boolean;

  // 全局命令面板与图谱画布弹窗
  isCommandPaletteOpen: boolean;
  isGraphModalOpen: boolean;
  isManuscriptSearchOpen: boolean;
  isOutlineBoardOpen: boolean;
  isChapterSnapshotOpen: boolean;
  isReferencePaneOpen: boolean;
  referencePaneNodeId: string | null;

  // 侧边栏宽度可调节 (持久化)
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  setLeftSidebarWidth: (width: number) => void;
  setRightSidebarWidth: (width: number) => void;

  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleZenMode: () => void;
  setLeftSidebarOpen: (open: boolean) => void;
  setRightSidebarOpen: (open: boolean) => void;
  setZenMode: (zen: boolean) => void;

  toggleCommandPalette: () => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  toggleGraphModal: () => void;
  setIsGraphModalOpen: (open: boolean) => void;
  setIsManuscriptSearchOpen: (open: boolean) => void;
  setIsOutlineBoardOpen: (open: boolean) => void;
  setIsChapterSnapshotOpen: (open: boolean) => void;
  setIsReferencePaneOpen: (open: boolean) => void;
  toggleReferencePane: () => void;
  setReferencePaneNodeId: (nodeId: string | null) => void;

  // 伴写面板内嵌文风调优状态
  isWritingStylePanelOpen: boolean;
  setIsWritingStylePanelOpen: (open: boolean) => void;
  openWritingStylePanel: () => void;

  // 排版控制方法
  setFontFamily: (family: LiteraryFontFamily) => void;
  toggleFontFamily: () => void;
  setFontSize: (size: number) => void;
  setLineHeight: (height: number) => void;
  toggleFirstLineIndent: () => void;
  setFirstLineIndent: (indent: boolean) => void;
  setPaperTheme: (theme: PaperTheme) => void;
  togglePaperMode: () => void;
  toggleTypewriterMode: () => void;
  toggleFocusMode: () => void;
  setEditorMaxWidth: (maxWidth: EditorMaxWidth) => void;
  toggleChapterOutline: () => void;
  handleWindowResize: (width: number) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      isLeftSidebarOpen: true,
      isRightSidebarOpen: true,
      isZenMode: false,
      savedLeftState: true,
      savedRightState: false,

      agentActiveTab: 'chat',
      setAgentActiveTab: (tab: AgentPanelTab) => set({ agentActiveTab: tab }),
      openAgentWithTab: (tab: AgentPanelTab) => {
        const { isZenMode } = get();
        set({
          isZenMode: false,
          isRightSidebarOpen: true,
          agentActiveTab: tab,
        });
      },

      fontFamily: 'serif',
      fontSize: 17,
      lineHeight: 1.95,
      firstLineIndent: true,
      paperTheme: 'default',
      accentTheme: 'iris',
      setAccentTheme: (theme) => set({ accentTheme: theme }),
      typewriterMode: false,
      focusMode: false,
      editorMaxWidth: 'standard',
      isChapterOutlineOpen: false,

      isCommandPaletteOpen: false,
      isGraphModalOpen: false,
      isManuscriptSearchOpen: false,
      isOutlineBoardOpen: false,
      isChapterSnapshotOpen: false,
      isReferencePaneOpen: false,
      referencePaneNodeId: null,

      leftSidebarWidth: 260,
      rightSidebarWidth: 340,
      setLeftSidebarWidth: (width: number) =>
        set({ leftSidebarWidth: Math.max(180, Math.min(480, width)) }),
      setRightSidebarWidth: (width: number) =>
        set({ rightSidebarWidth: Math.max(260, Math.min(600, width)) }),

      toggleCommandPalette: () =>
        set((state) => ({ isCommandPaletteOpen: !state.isCommandPaletteOpen })),
      setIsCommandPaletteOpen: (open: boolean) => set({ isCommandPaletteOpen: open }),

      toggleGraphModal: () => set((state) => ({ isGraphModalOpen: !state.isGraphModalOpen })),
      setIsGraphModalOpen: (open: boolean) => set({ isGraphModalOpen: open }),
      setIsManuscriptSearchOpen: (open: boolean) => set({ isManuscriptSearchOpen: open }),
      setIsOutlineBoardOpen: (open: boolean) => set({ isOutlineBoardOpen: open }),
      setIsChapterSnapshotOpen: (open: boolean) => set({ isChapterSnapshotOpen: open }),
      setIsReferencePaneOpen: (open: boolean) => set({ isReferencePaneOpen: open }),
      toggleReferencePane: () =>
        set((state) => ({ isReferencePaneOpen: !state.isReferencePaneOpen })),
      setReferencePaneNodeId: (nodeId: string | null) => set({ referencePaneNodeId: nodeId }),

      isWritingStylePanelOpen: false,
      setIsWritingStylePanelOpen: (open: boolean) => set({ isWritingStylePanelOpen: open }),
      openWritingStylePanel: () =>
        set({ isRightSidebarOpen: true, isWritingStylePanelOpen: true, isZenMode: false }),

      toggleLeftSidebar: () => {
        const { isLeftSidebarOpen, isZenMode } = get();
        if (isZenMode) {
          set({ isZenMode: false, isLeftSidebarOpen: true });
        } else {
          set({ isLeftSidebarOpen: !isLeftSidebarOpen });
        }
      },

      toggleRightSidebar: () => {
        const { isRightSidebarOpen, isZenMode } = get();
        if (isZenMode) {
          set({ isZenMode: false, isRightSidebarOpen: true });
        } else {
          set({ isRightSidebarOpen: !isRightSidebarOpen });
        }
      },

      toggleZenMode: () => {
        const { isZenMode, isLeftSidebarOpen, isRightSidebarOpen, savedLeftState, savedRightState } = get();
        if (!isZenMode) {
          set({
            isZenMode: true,
            savedLeftState: isLeftSidebarOpen,
            savedRightState: isRightSidebarOpen,
            isLeftSidebarOpen: false,
            isRightSidebarOpen: false,
          });
        } else {
          set({
            isZenMode: false,
            isLeftSidebarOpen: savedLeftState,
            isRightSidebarOpen: savedRightState,
          });
        }
      },

      setLeftSidebarOpen: (open: boolean) => set({ isLeftSidebarOpen: open }),
      setRightSidebarOpen: (open: boolean) => set({ isRightSidebarOpen: open }),
      setZenMode: (zen: boolean) => {
        const { isZenMode } = get();
        if (zen !== isZenMode) {
          get().toggleZenMode();
        }
      },

      setFontFamily: (family: LiteraryFontFamily) => set({ fontFamily: family }),

      toggleFontFamily: () => {
        const { fontFamily } = get();
        const order: LiteraryFontFamily[] = ['serif', 'sans', 'kaiti', 'fangsong'];
        const nextIdx = (order.indexOf(fontFamily) + 1) % order.length;
        set({ fontFamily: order[nextIdx] });
      },

      setFontSize: (size: number) => set({ fontSize: Math.max(13, Math.min(28, size)) }),

      setLineHeight: (height: number) =>
        set({ lineHeight: Math.max(1.4, Math.min(2.8, parseFloat(height.toFixed(2)))) }),

      toggleFirstLineIndent: () => set((state) => ({ firstLineIndent: !state.firstLineIndent })),
      setFirstLineIndent: (indent: boolean) => set({ firstLineIndent: indent }),

      setPaperTheme: (theme: PaperTheme) =>
        set({ paperTheme: theme }),

      togglePaperMode: () => {
        const { paperTheme } = get();
        const nextTheme: PaperTheme = paperTheme === 'paper' ? 'default' : 'paper';
        set({ paperTheme: nextTheme });
      },

      toggleTypewriterMode: () => set((state) => ({ typewriterMode: !state.typewriterMode })),

      toggleFocusMode: () => set((state) => ({ focusMode: !state.focusMode })),

      setEditorMaxWidth: (maxWidth: EditorMaxWidth) => set({ editorMaxWidth: maxWidth }),

      toggleChapterOutline: () =>
        set((state) => ({ isChapterOutlineOpen: !state.isChapterOutlineOpen })),

      handleWindowResize: (width: number) => {
        const { isZenMode, isRightSidebarOpen, isLeftSidebarOpen } = get();
        if (isZenMode) return;
        if (width < 1180 && isRightSidebarOpen) {
          set({ isRightSidebarOpen: false });
        }
        if (width < 800 && isLeftSidebarOpen) {
          set({ isLeftSidebarOpen: false });
        }
      },
    }),
    {
      name: 'archilore-typography-settings',
      partialize: (state) => ({
        isRightSidebarOpen: state.isRightSidebarOpen,
        fontFamily: state.fontFamily,
        fontSize: state.fontSize,
        lineHeight: state.lineHeight,
        firstLineIndent: state.firstLineIndent,
        paperTheme: state.paperTheme,
        accentTheme: state.accentTheme,
        typewriterMode: state.typewriterMode,
        focusMode: state.focusMode,
        editorMaxWidth: state.editorMaxWidth,
        leftSidebarWidth: state.leftSidebarWidth,
        rightSidebarWidth: state.rightSidebarWidth,
      }),
    }
  )
);

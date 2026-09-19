// ============================================================================
// ArchiLore — Zustand Store: UI Layout & Zen Mode
// 侧边栏折叠、专注模式 (Zen Mode) 与界面布局状态
// ============================================================================

import { create } from 'zustand';

interface UIState {
  isLeftSidebarOpen: boolean;
  isRightSidebarOpen: boolean;
  isZenMode: boolean;
  savedLeftState: boolean;
  savedRightState: boolean;

  // 字体与阅读护眼偏好
  fontFamily: 'serif' | 'sans';
  fontSize: number;
  paperMode: boolean;
  typewriterMode: boolean;
  focusMode: boolean;
  isChapterOutlineOpen: boolean;

  // 全局命令面板与图谱画布弹窗
  isCommandPaletteOpen: boolean;
  isGraphModalOpen: boolean;

  // 侧边栏宽度可调节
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

  toggleFontFamily: () => void;
  setFontSize: (size: number) => void;
  togglePaperMode: () => void;
  toggleTypewriterMode: () => void;
  toggleFocusMode: () => void;
  toggleChapterOutline: () => void;
  handleWindowResize: (width: number) => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  isLeftSidebarOpen: true,
  isRightSidebarOpen: true,
  isZenMode: false,
  savedLeftState: true,
  savedRightState: true,

  fontFamily: 'serif',
  fontSize: 17,
  paperMode: false,
  typewriterMode: false,
  focusMode: false,
  isChapterOutlineOpen: false,

  isCommandPaletteOpen: false,
  isGraphModalOpen: false,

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
      // 开启专注模式：记录原侧边栏状态并隐藏两侧
      set({
        isZenMode: true,
        savedLeftState: isLeftSidebarOpen,
        savedRightState: isRightSidebarOpen,
        isLeftSidebarOpen: false,
        isRightSidebarOpen: false,
      });
    } else {
      // 退出专注模式：恢复进入前的侧边栏状态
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

  toggleFontFamily: () =>
    set((state) => ({ fontFamily: state.fontFamily === 'serif' ? 'sans' : 'serif' })),

  setFontSize: (size: number) => set({ fontSize: Math.max(14, Math.min(24, size)) }),

  togglePaperMode: () => set((state) => ({ paperMode: !state.paperMode })),

  toggleTypewriterMode: () => set((state) => ({ typewriterMode: !state.typewriterMode })),

  toggleFocusMode: () => set((state) => ({ focusMode: !state.focusMode })),

  toggleChapterOutline: () =>
    set((state) => ({ isChapterOutlineOpen: !state.isChapterOutlineOpen })),

  handleWindowResize: (width: number) => {
    const { isZenMode, isRightSidebarOpen } = get();
    if (isZenMode) return;
    // 视口小于 1024px 时自动收起右侧伴写面板以保证编辑器画布宽度
    if (width < 1024 && isRightSidebarOpen) {
      set({ isRightSidebarOpen: false });
    }
  },
}));

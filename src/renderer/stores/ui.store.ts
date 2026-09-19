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

  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleZenMode: () => void;
  setLeftSidebarOpen: (open: boolean) => void;
  setRightSidebarOpen: (open: boolean) => void;
  setZenMode: (zen: boolean) => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  isLeftSidebarOpen: true,
  isRightSidebarOpen: true,
  isZenMode: false,
  savedLeftState: true,
  savedRightState: true,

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
}));

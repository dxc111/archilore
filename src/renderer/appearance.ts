import { useLayoutEffect } from 'react';
import { useUIStore } from './stores/ui.store';

export type AccentTheme = 'iris' | 'teal' | 'leaf' | 'ochre' | 'coral' | 'plum';

export const ACCENT_THEMES: ReadonlyArray<{ id: AccentTheme; name: string; color: string }> = [
  { id: 'iris', name: '鸢尾蓝', color: '#5671cb' },
  { id: 'teal', name: '松石青', color: '#287d87' },
  { id: 'leaf', name: '苔叶绿', color: '#4d7b52' },
  { id: 'ochre', name: '麦穗金', color: '#95651e' },
  { id: 'coral', name: '陶土红', color: '#b35b48' },
  { id: 'plum', name: '莓果紫', color: '#8760aa' },
];

export const PAPER_THEMES = [
  { id: 'default', name: '白纸', background: '#fafafa', foreground: '#292b35' },
  { id: 'paper', name: '羊皮纸', background: '#fbf8f1', foreground: '#453e35' },
  { id: 'eyecare', name: '豆沙绿', background: '#e8f0e6', foreground: '#304833' },
  { id: 'night', name: '墨砚黑', background: '#121214', foreground: '#f1f0f4' },
] as const;

/** Apply at the document root so menus rendered through portals share the same theme. */
export function useAppearance(): void {
  const paper = useUIStore((state) => state.paperTheme);
  const accent = useUIStore((state) => state.accentTheme);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = accent;
    root.classList.toggle('dark', paper === 'night');
    for (const theme of ['paper', 'eyecare', 'night']) {
      root.classList.toggle(`theme-${theme}`, paper === theme);
    }
    document.body.classList.toggle('dark', paper === 'night');
  }, [paper, accent]);
}

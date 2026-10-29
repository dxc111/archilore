import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

interface AnchoredPopupOptions {
  width: number;
  align?: 'start' | 'end';
  gap?: number;
}

/**
 * Places a portaled popup under its anchor. Panels inside a container-type
 * ancestor cannot blur the page behind them, so callers render into document.body.
 */
export function useAnchoredPopup(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  { width, align = 'end', gap = 8 }: AnchoredPopupOptions,
): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({});

  useLayoutEffect(() => {
    if (!open) return;

    const place = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const panelWidth = Math.min(width, window.innerWidth - 16);
      const rawLeft = align === 'end' ? rect.right - panelWidth : rect.left;
      const left = Math.max(8, Math.min(rawLeft, window.innerWidth - panelWidth - 8));
      const height = panelRef.current?.offsetHeight ?? 0;
      let top = rect.bottom + gap;
      if (height > 0 && top + height > window.innerHeight - 8) {
        const above = rect.top - gap - height;
        top = above >= 8 ? above : Math.max(8, window.innerHeight - 8 - height);
      }
      setStyle({
        position: 'fixed',
        top,
        left,
        width: panelWidth,
        zIndex: 80,
      });
    };

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, anchorRef, panelRef, width, align, gap]);

  return style;
}

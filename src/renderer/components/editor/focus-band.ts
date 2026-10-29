export interface ParagraphFocusWindow {
  tall: boolean;
  caretY: number;
  span: number;
  line: number;
}

/**
 * A short paragraph stays fully clear. A paragraph taller than six lines
 * keeps a band around the caret, so the rest of the same paragraph can fade.
 */
export function paragraphFocusWindow(
  blockHeight: number,
  lineHeight: number,
  bandTop: number,
  bandBottom: number,
): ParagraphFocusWindow {
  const line = lineHeight > 0 ? lineHeight : 32;
  const top = Math.min(bandTop, bandBottom);
  const bottom = Math.max(bandTop, bandBottom);
  const center = (top + bottom) / 2;
  const half = (bottom - top) / 2;
  return {
    tall: blockHeight > line * 6,
    caretY: Math.min(Math.max(center, 0), Math.max(blockHeight, 0)),
    span: Math.max(0, half - line * 0.5),
    line,
  };
}

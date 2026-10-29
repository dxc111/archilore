import { describe, expect, it } from 'vitest';
import { paragraphFocusWindow } from '../../src/renderer/components/editor/focus-band';

describe('单段聚焦的长段落窗口', () => {
  it('六行以内的段落整段保持清晰', () => {
    const window = paragraphFocusWindow(180, 32, 20, 52);
    expect(window.tall).toBe(false);
  });

  it('超过六行时以光标为中心，选区更高则窗口跟着加高', () => {
    const caret = paragraphFocusWindow(640, 32, 300, 332);
    expect(caret.tall).toBe(true);
    expect(caret.caretY).toBe(316);
    expect(caret.span).toBe(0);

    const selection = paragraphFocusWindow(640, 32, 200, 456);
    expect(selection.caretY).toBe(328);
    expect(selection.span).toBe(112);
  });
});

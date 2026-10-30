import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Palette, X } from 'lucide-react';
import { ACCENT_THEMES, PAPER_THEMES } from '../../appearance';
import { useUIStore } from '../../stores/ui.store';
import { useDialog } from './useDialog';
import { useAnchoredPopup } from './useAnchoredPopup';

export function AppearancePicker(): React.JSX.Element {
  const { accentTheme, paperTheme, setAccentTheme, setPaperTheme } = useUIStore();
  return (
    <div className="appearance-picker">
      <fieldset>
        <legend>主题色</legend>
        <div className="accent-options">
          {ACCENT_THEMES.map((theme) => (
            <button key={theme.id} type="button" aria-label={theme.name} aria-pressed={accentTheme === theme.id}
              onClick={() => setAccentTheme(theme.id)} className="accent-option">
              <span className="accent-swatch" style={{ background: theme.color }}>
                {accentTheme === theme.id && <Check size={15} aria-hidden="true" />}
              </span>
              <span>{theme.name}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>稿纸底色</legend>
        <div className="paper-options">
          {PAPER_THEMES.map((theme) => (
            <button key={theme.id} type="button" aria-label={theme.name} aria-pressed={paperTheme === theme.id}
              onClick={() => setPaperTheme(theme.id)} className="paper-option"
              style={{ background: theme.background, color: theme.foreground }}>
              <span className="paper-sample" aria-hidden="true">Aa</span>
              <span>{theme.name}</span>
              {paperTheme === theme.id && <Check size={12} className="paper-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function AppearanceMenu(): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useDialog(open, () => setOpen(false), triggerRef);
  const style = useAnchoredPopup(open, anchorRef, panelRef, { width: 340 });
  return (
    <div ref={anchorRef}>
      <button ref={triggerRef} type="button" className="welcome-quiet" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(!open)}><Palette size={16} />外观</button>
      {open && createPortal(<>
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
        <div ref={panelRef} role="dialog" aria-label="外观" aria-modal="true" tabIndex={-1}
          style={{ ...style, visibility: typeof style.top === 'number' ? 'visible' : 'hidden' }}
          className="popover-panel appearance-popover p-5 outline-none">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">让书桌更合心意</h2>
            <button className="toolbar-btn" type="button" aria-label="关闭外观" onClick={() => setOpen(false)}><X size={16} /></button>
          </div>
          <AppearancePicker />
          <p className="mt-4 text-xs text-[var(--label-secondary)]">立即生效，自动记住你的选择。</p>
        </div>
      </>, document.body)}
    </div>
  );
}

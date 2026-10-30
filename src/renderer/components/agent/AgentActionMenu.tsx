import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useAnchoredPopup } from '../common/useAnchoredPopup';
import { useDialog } from '../common/useDialog';

interface AgentActionMenuProps {
  label: string;
  children?: ReactNode;
  footer?: ReactNode;
  items: Array<{
    label: string;
    icon: LucideIcon;
    onSelect: () => void;
    disabled?: boolean;
    active?: boolean;
  }>;
}

export function AgentActionMenu({ label, children, items, footer }: AgentActionMenuProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useDialog(open, () => setOpen(false), triggerRef);
  const style = useAnchoredPopup(open, triggerRef, panelRef, { width: 188, gap: 4 });

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !triggerRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open, panelRef]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-xs text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
      >
        {children ?? <MoreHorizontal className="h-4 w-4" />}
      </button>
      {open && createPortal(
        <div
          ref={panelRef}
          id={id}
          role="menu"
          tabIndex={-1}
          aria-label={label}
          style={style}
          className="menu-panel p-1"
          onKeyDown={(event) => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
            const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
              : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
            buttons[next]?.focus();
          }}
        >
          {items.map(({ label: itemLabel, icon: Icon, onSelect, disabled, active }) => (
            <button
              key={itemLabel}
              type="button"
              role={active === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={active}
              disabled={disabled}
              className={`menu-item whitespace-nowrap disabled:opacity-40 ${active ? 'bg-[var(--fill-secondary)] text-[var(--accent)]' : ''}`}
              onClick={() => { setOpen(false); onSelect(); }}
            >
              <Icon className="shrink-0" />
              {itemLabel}
            </button>
          ))}
          {footer && <div className="mt-1 border-t border-[var(--separator)] px-2 py-2 text-[11px] leading-relaxed text-zinc-500">{footer}</div>}
        </div>,
        document.body,
      )}
    </>
  );
}

import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

const dialogStack: HTMLElement[] = [];

/** Keeps keyboard focus inside the topmost open dialog and closes it on Escape. */
export function useDialog(open: boolean, onClose: () => void, returnFocusRef?: RefObject<HTMLElement | null>): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (!node) return;
    dialogStack.push(node);
    // WebKit does not focus buttons on pointer click, so popovers supply their trigger.
    const previouslyFocused = returnFocusRef?.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    const focusable = (): HTMLElement[] =>
      [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) =>
        !element.hasAttribute('disabled') && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden'
      );

    const focusTimer = window.setTimeout(() => {
      if (dialogStack[dialogStack.length - 1] !== node) return;
      const items = focusable();
      const initial = items.find((element) => element.hasAttribute('data-autofocus'));
      if (initial) initial.focus();
      else if (!node.contains(document.activeElement)) (items[0] ?? node).focus();
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== node) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !(active instanceof Node) || !node.contains(active);
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      const index = dialogStack.lastIndexOf(node);
      if (index >= 0) dialogStack.splice(index, 1);
      // Menu actions may deliberately return focus to the editor or open another dialog.
      if (previouslyFocused?.isConnected && (node.contains(document.activeElement) || document.activeElement === document.body)) {
        previouslyFocused.focus();
      }
    };
  }, [open, returnFocusRef]);

  return ref;
}

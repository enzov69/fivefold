import { useLayoutEffect, useRef } from 'preact/hooks';

/** Open sheets and dialogs, most recent last. Escape closes only the top one. */
const stack: { current: () => void }[] = [];

function onKeyDown(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const top = stack.at(-1);
  if (!top) return;
  e.preventDefault();
  top.current();
}

/** Calls `close` when Escape is pressed (on a keyboard) while this sheet is the top one. Pass null to opt out. */
export function useEscape(close: (() => void) | null): void {
  const handler = useRef(close);
  handler.current = close;
  const active = close !== null;
  // A layout effect, so Escape works from the moment the sheet appears.
  useLayoutEffect(() => {
    if (!active) return;
    const entry = { current: () => handler.current?.() };
    stack.push(entry);
    if (stack.length === 1) document.addEventListener('keydown', onKeyDown);
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      if (stack.length === 0) document.removeEventListener('keydown', onKeyDown);
    };
  }, [active]);
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export const NOTICE_DURATION_MS = 3000;

/**
 * Avviso a comparsa: si chiude da solo dopo `durationMs`, con Escape o toccando fuori dal contenitore.
 * `ref` va messo sul contenitore del pulsante e dell'avviso (un tocco dentro non lo chiude).
 */
export function usePopoverNotice<T extends HTMLElement>(durationMs = NOTICE_DURATION_MS) {
  const [open, setOpen] = useState(false);
  const ref = useRef<T | null>(null);

  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((value) => !value), []);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(close, durationMs);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    const onPointerDown = (event: Event) => {
      const target = event.target;
      if (ref.current && target instanceof Node && ref.current.contains(target)) return;
      close();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open, durationMs, close]);

  return { open, toggle, close, ref };
}

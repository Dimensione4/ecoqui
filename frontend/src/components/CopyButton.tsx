'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';

export interface CopyButtonProps {
  text: string;
  label: string;
  doneLabel: string;
  /** Nome accessibile completo (es. "Copia le coordinate"). */
  ariaLabel: string;
}

/** Copia un testo negli appunti e lo conferma con un messaggio per lettori di schermo. */
export function CopyButton({ text, label, doneLabel, ariaLabel }: CopyButtonProps) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 2000);
    } catch {
      // Appunti non disponibili: il testo resta comunque visibile e selezionabile.
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={ariaLabel}
        className="inline-flex touch-target items-center gap-2 rounded-full bg-surface-container-lowest px-4 type-label-lg text-primary shadow-sm"
      >
        <Icon name="content_copy" size="1.25rem" />
        {label}
      </button>
      <span role="status" className="sr-only">
        {done ? doneLabel : ''}
      </span>
    </>
  );
}

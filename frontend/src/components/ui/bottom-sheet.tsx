import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export interface BottomSheetProps {
  title: string;
  /** Testo breve accanto al titolo, visibile anche da chiuso (es. "3 segnalazioni"). */
  summary?: string;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  children: ReactNode;
  className?: string;
}

/**
 * Pannello inferiore non modale con due stati (compatto / aperto).
 * Si apre con un bottone (tastiera, lettori di schermo e dita poco precise) invece del solo trascinamento.
 */
export function BottomSheet({
  title,
  summary,
  expanded,
  onExpandedChange,
  children,
  className,
}: BottomSheetProps) {
  const contentId = useId();
  return (
    <section
      aria-label={title}
      className={cn(
        'glass-3 rounded-t-xl shadow-[0_-8px_32px_-8px_rgba(11,21,14,0.12)]',
        className,
      )}
    >
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => onExpandedChange(!expanded)}
          className="flex w-full touch-target flex-col items-stretch gap-2 rounded-t-xl px-5 pt-3 pb-2 text-left"
        >
          <span
            aria-hidden="true"
            className="mx-auto block h-1.5 w-10 rounded-full bg-outline-variant"
          />
          <span className="flex items-center justify-between gap-3">
            <span className="type-headline-sm text-on-surface">{title}</span>
            <span className="flex items-center gap-1 type-label-lg text-on-surface-variant">
              {summary}
              <Icon name={expanded ? 'expand_more' : 'expand_less'} />
            </span>
          </span>
        </button>
      </h2>
      <div id={contentId} hidden={!expanded} className="max-h-[50dvh] overflow-y-auto px-5 pb-5">
        {children}
      </div>
    </section>
  );
}

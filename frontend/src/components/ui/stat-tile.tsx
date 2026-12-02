import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';

export interface StatTileProps {
  label: string;
  /** Numero o testo; `null` = non ancora disponibile (mostra un trattino). */
  value: number | string | null;
  hint?: string;
  icon: IconName;
  tone?: 'primary' | 'error' | 'info';
  className?: string;
}

const TONES = {
  primary: 'bg-secondary-container text-primary',
  error: 'bg-error-container text-on-error-container',
  info: 'bg-surface-container-high text-tertiary',
} as const;

/** Tessera con un numero reale (conteggi dall'API). Con `null` mostra "—". */
export function StatTile({ label, value, hint, icon, tone = 'primary', className }: StatTileProps) {
  return (
    <div className={cn('glass-1 flex flex-col gap-2 rounded-lg p-4', className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="type-label-lg text-on-surface-variant">{label}</p>
        <span
          aria-hidden="true"
          className={cn('grid size-9 shrink-0 place-items-center rounded-full', TONES[tone])}
        >
          <Icon name={icon} size="1.25rem" />
        </span>
      </div>
      <p className="type-headline-lg-mobile text-on-surface">{value ?? '—'}</p>
      {hint ? <p className="type-body-md text-on-surface-variant">{hint}</p> : null}
    </div>
  );
}

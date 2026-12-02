import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';

export interface ComingSoonProps {
  icon: IconName;
  title: string;
  /** Testo del distintivo, già tradotto (es. "In arrivo"). */
  badge: string;
  children?: ReactNode;
  className?: string;
}

/**
 * Funzione prevista ma non ancora disponibile (il backend non ce l'ha): una sezione onesta,
 * ben visibile come "In arrivo", senza numeri inventati né pulsanti che non fanno nulla.
 */
export function ComingSoon({ icon, title, badge, children, className }: ComingSoonProps) {
  return (
    <section
      className={cn(
        'flex items-start gap-3 rounded-lg border-2 border-dashed border-outline-variant bg-surface-container-low p-4',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-container-highest text-on-surface-variant"
      >
        <Icon name={icon} />
      </span>
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="type-title-md text-on-surface">{title}</h3>
          <span className="rounded-full bg-tertiary-container px-3 py-1 type-label-lg text-on-tertiary-container">
            {badge}
          </span>
        </div>
        {children ? <p className="type-body-md text-on-surface-variant">{children}</p> : null}
      </div>
    </section>
  );
}

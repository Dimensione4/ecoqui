import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';
import type { ReportStatus } from '@/lib/api/schemas';
import { timelineStates, type TimelineStep } from './timeline';

export interface StatusTimelineProps {
  status: ReportStatus;
  labels: Record<TimelineStep, string>;
  listLabel: string;
}

/** Percorso Segnalata → Verificata → In carico → Ripulita, con testo (mai solo il colore). */
export function StatusTimeline({ status, labels, listLabel }: StatusTimelineProps) {
  return (
    <ol aria-label={listLabel} className="grid grid-cols-4 gap-1">
      {timelineStates(status).map(({ step, state }) => (
        <li
          key={step}
          aria-current={state === 'current' ? 'step' : undefined}
          className="flex flex-col items-center gap-2 text-center"
        >
          <span
            aria-hidden="true"
            className={cn(
              'grid size-10 place-items-center rounded-full',
              state === 'done' && 'bg-primary text-on-primary',
              state === 'current' && 'bg-secondary-container text-primary ring-2 ring-primary',
              state === 'todo' && 'bg-surface-container-high text-on-surface-variant',
            )}
          >
            <Icon name={state === 'done' ? 'check_circle' : state === 'current' ? 'schedule' : 'task_alt'} size="1.25rem" />
          </span>
          <span
            className={cn(
              'type-label-lg',
              state === 'todo' ? 'text-on-surface-variant' : 'text-on-surface',
              state === 'current' && 'font-bold text-primary',
            )}
          >
            {labels[step]}
          </span>
        </li>
      ))}
    </ol>
  );
}

import { cn } from '@/lib/cn';

export interface StepperStep {
  id: string;
  label: string;
}

export interface StepperProps {
  steps: readonly StepperStep[];
  /** Passo corrente, da 1 a steps.length. */
  current: number;
  /** Nome accessibile della lista ("Avanzamento della segnalazione"). */
  label: string;
  /** Testo visibile, es. "Passo 2 di 3". */
  progressText: string;
  className?: string;
}

/**
 * Barra di avanzamento a segmenti: ogni passo è una vaschetta squadrata che si riempie con una transizione
 * fluida quando si avanza (e si svuota quando si torna indietro). Il segmento attivo ha un riflesso che scorre
 * piano (solo se l'utente non ha chiesto meno animazioni). Sotto: il testo "Passo X di N" e le etichette.
 */
export function Stepper({ steps, current, label, progressText, className }: StepperProps) {
  return (
    <div className={cn('glass-1 rounded-sm px-5 py-3', className)}>
      <p className="type-label-lg text-primary">{progressText}</p>
      <ol aria-label={label} className="mt-2 flex gap-2">
        {steps.map((step, index) => {
          const position = index + 1;
          const isCurrent = position === current;
          const isDone = position < current;
          const filled = isCurrent || isDone;
          return (
            <li key={step.id} aria-current={isCurrent ? 'step' : undefined} className="flex-1">
              <span
                aria-hidden="true"
                data-state={isCurrent ? 'current' : isDone ? 'done' : 'todo'}
                className="relative block h-2.5 overflow-hidden rounded-xs bg-outline-variant"
              >
                <span
                  className={cn(
                    'absolute inset-0 origin-left rounded-xs bg-primary',
                    'transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.3,0,0,1)] motion-reduce:transition-none',
                    filled ? 'scale-x-100' : 'scale-x-0',
                    isDone && 'opacity-60',
                  )}
                />
                {isCurrent ? (
                  <span className="stepper-shimmer absolute inset-y-0 left-0 w-full motion-reduce:hidden" />
                ) : null}
              </span>
              <span
                className={cn(
                  'mt-1 block type-label-lg',
                  isCurrent ? 'font-bold text-primary' : 'text-on-surface-variant',
                )}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

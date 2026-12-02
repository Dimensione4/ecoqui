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

/** Pillola di avanzamento: testo "Passo X di N" + un segmento per passo con la sua etichetta. */
export function Stepper({ steps, current, label, progressText, className }: StepperProps) {
  return (
    <div className={cn('glass-1 rounded-full px-5 py-3', className)}>
      <p className="type-label-lg text-primary">{progressText}</p>
      <ol aria-label={label} className="mt-2 flex gap-2">
        {steps.map((step, index) => {
          const position = index + 1;
          const isCurrent = position === current;
          const isDone = position < current;
          return (
            <li key={step.id} aria-current={isCurrent ? 'step' : undefined} className="flex-1">
              <span
                aria-hidden="true"
                className={cn(
                  'block h-2 rounded-full',
                  isCurrent || isDone ? 'bg-primary' : 'bg-outline-variant',
                  isDone && 'opacity-60',
                )}
              />
              <span
                className={cn(
                  'mt-1 block type-label-lg',
                  isCurrent ? 'text-primary' : 'text-on-surface-variant',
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

import { useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface ToggleProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'role' | 'children'
> {
  label: string;
  hint?: string;
}

/** Interruttore: un <input type="checkbox" role="switch"> nativo con etichetta cliccabile. */
export function Toggle({ label, hint, className, ...input }: ToggleProps) {
  const labelId = useId();
  const hintId = useId();
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center justify-between gap-4 touch-target',
        className,
      )}
    >
      <span className="flex-1">
        <span id={labelId} className="block type-title-md text-on-surface">
          {label}
        </span>
        {hint ? (
          <span id={hintId} className="block type-body-md text-on-surface-variant">
            {hint}
          </span>
        ) : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        // Il nome accessibile è solo l'etichetta: la descrizione sta dentro <label> e altrimenti
        // finirebbe nel nome. aria-labelledby ha la precedenza sul contenuto del <label>.
        aria-labelledby={labelId}
        aria-describedby={hint ? hintId : undefined}
        {...input}
      />
      <span
        aria-hidden="true"
        className={cn(
          'relative h-8 w-14 shrink-0 rounded-full bg-outline transition-colors duration-150',
          "after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:transition-transform after:duration-150 after:content-['']",
          'peer-checked:bg-primary peer-checked:after:translate-x-6 peer-disabled:opacity-60',
          'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tertiary-container',
        )}
      />
    </label>
  );
}

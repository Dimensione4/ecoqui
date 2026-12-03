import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';
import { Icon3D, type Icon3DName } from './icon3d';

export interface ChipProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'children'
> {
  label: ReactNode;
  icon?: IconName;
  /** Illustrazione 3D al posto dell'icona (solo variante "chip"). */
  illustration?: Icon3DName;
  /** "square": angoli piccoli (token radius-sm / radius-xs) invece dei tondi. */
  shape?: 'round' | 'square';
  /** "radio" per scelte esclusive, "checkbox" per filtri multipli. */
  type?: 'radio' | 'checkbox';
  /** "chip": pillola con icona sopra al testo; "segment": segmento di un controllo segmentato. */
  variant?: 'chip' | 'segment';
}

const FOCUS =
  'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-tertiary-container';

/**
 * Chip basato su un vero <input>: tastiera, frecce nei gruppi radio e lettori di schermo funzionano gratis.
 * L'input è nascosto visivamente (sr-only) ma resta focusabile; lo stile segue lo stato con `peer`.
 */
export function Chip({
  label,
  icon,
  illustration,
  shape = 'round',
  type = 'radio',
  variant = 'chip',
  className,
  ...input
}: ChipProps) {
  return (
    <label
      className={cn(
        'relative inline-flex cursor-pointer',
        variant === 'segment' && 'flex-1',
        className,
      )}
    >
      <input type={type} className="peer sr-only" {...input} />
      {variant === 'chip' ? (
        <span
          className={cn(
            'flex touch-target min-w-24 flex-col items-center justify-center gap-1 border-2 border-outline-variant',
            shape === 'square' ? 'rounded-sm' : 'rounded-lg',
            'bg-surface-container-lowest px-3 py-3 text-center type-label-lg text-on-surface transition-colors duration-150',
            'peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-disabled:opacity-60',
            FOCUS,
          )}
        >
          {illustration ? (
            <Icon3D name={illustration} size={40} />
          ) : icon ? (
            <Icon name={icon} />
          ) : null}
          <span>{label}</span>
        </span>
      ) : (
        <span
          className={cn(
            'flex touch-target w-full items-center justify-center gap-1 px-4 py-2 text-center type-title-md text-on-surface',
            shape === 'square' ? 'rounded-xs' : 'rounded-full',
            'transition-colors duration-150 peer-checked:bg-primary peer-checked:text-on-primary peer-disabled:opacity-60',
            FOCUS,
          )}
        >
          {icon ? <Icon name={icon} /> : null}
          <span>{label}</span>
        </span>
      )}
    </label>
  );
}

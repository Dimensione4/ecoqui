import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';

export type ButtonVariant = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

const BASE =
  'inline-flex touch-target items-center justify-center gap-2 type-title-md select-none ' +
  'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary shadow-sm hover:bg-primary-container',
  secondary:
    'border-2 border-primary bg-surface-container-lowest text-primary hover:bg-brand-mint-wash',
  tonal: 'bg-secondary-container text-primary hover:bg-primary-fixed',
  ghost: 'text-primary hover:bg-brand-mint-wash',
  danger: 'bg-error text-on-error shadow-sm hover:opacity-90',
};

/** "pill": tutto tondo (default). "square": angoli piccoli (token radius-sm), come nel flusso di segnalazione. */
export type ButtonShape = 'pill' | 'square';

const SHAPES: Record<ButtonShape, string> = {
  pill: 'rounded-full',
  square: 'rounded-sm',
};

const SIZES: Record<ButtonSize, string> = {
  md: 'px-6 py-2',
  lg: 'min-h-14 px-8 py-3',
};

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  shape?: ButtonShape;
}

/** Classi del bottone, riusabili su <a>/<Link> che devono avere lo stesso aspetto. */
export function buttonStyles({
  variant = 'primary',
  size = 'md',
  fullWidth,
  shape = 'pill',
}: ButtonStyleOptions = {}) {
  return cn(BASE, SHAPES[shape], VARIANTS[variant], SIZES[size], fullWidth && 'w-full');
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyleOptions {
  /** Mostra uno spinner, imposta aria-busy e disabilita il click. */
  loading?: boolean;
  icon?: IconName;
  children: ReactNode;
}

export function Button({
  variant,
  size,
  fullWidth,
  shape,
  loading = false,
  icon,
  className,
  disabled,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonStyles({ variant, size, fullWidth, shape }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : icon ? (
        <Icon name={icon} />
      ) : null}
      {children}
    </button>
  );
}

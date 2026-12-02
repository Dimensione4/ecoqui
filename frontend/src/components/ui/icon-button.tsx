import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'aria-label'
> {
  icon: IconName;
  /** Obbligatoria: il nome accessibile del bottone (e il tooltip). */
  label: string;
  variant?: 'plain' | 'tonal' | 'glass';
}

const VARIANTS = {
  plain: 'text-primary hover:bg-brand-mint-wash',
  tonal: 'bg-secondary-container text-primary hover:bg-primary-fixed',
  glass: 'glass-2 text-primary hover:bg-surface-container-lowest',
} as const;

export function IconButton({
  icon,
  label,
  variant = 'plain',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex touch-target items-center justify-center rounded-full transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

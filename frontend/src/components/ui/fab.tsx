import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './icon';

/** FAB da 56px (token). Esportato anche come classe per i link (<Link className={fabClassName}>). */
export const fabClassName =
  'inline-flex size-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-lg ' +
  'transition-transform duration-150 hover:bg-primary-container active:scale-95';

export interface FabProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children' | 'aria-label'
> {
  icon?: IconName;
  /** Nome accessibile obbligatorio. */
  label: string;
}

export function Fab({ icon = 'add', label, className, type = 'button', ...rest }: FabProps) {
  return (
    <button type={type} aria-label={label} className={cn(fabClassName, className)} {...rest}>
      <Icon name={icon} size="1.75rem" />
    </button>
  );
}

import type { ElementType, HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type GlassLevel = 1 | 2 | 3;

const LEVELS: Record<GlassLevel, string> = {
  1: 'glass-1',
  2: 'glass-2',
  3: 'glass-3',
};

export interface CardProps extends HTMLAttributes<HTMLElement> {
  level?: GlassLevel;
  as?: 'div' | 'section' | 'article' | 'aside' | 'li';
  padded?: boolean;
}

/** Superficie in vetro smerigliato (livelli dai token: glass-1/2/3, con fallback senza backdrop-filter). */
export function Card({ level = 1, as = 'div', padded = true, className, ...rest }: CardProps) {
  const Tag: ElementType = as;
  return <Tag className={cn(LEVELS[level], 'rounded-lg', padded && 'p-4', className)} {...rest} />;
}

'use client';

import type { ReactNode } from 'react';
import { buttonStyles } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';
import { markWelcomeSeen } from '@/lib/onboarding';

/** "Inizia ora": segna il benvenuto come visto e apre la mappa. */
export function StartButton({ children }: { children: ReactNode }) {
  return (
    <Link
      href="/"
      onClick={() => markWelcomeSeen(window.localStorage)}
      className={buttonStyles({ size: 'lg', fullWidth: true })}
    >
      {children}
      <Icon name="arrow_forward" />
    </Link>
  );
}

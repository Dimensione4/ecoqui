'use client';

import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';
import {
  hasSeenWelcome,
  isStandaloneDisplay,
  markWelcomeSeen,
  shouldShowWelcome,
} from '@/lib/onboarding';

/** Alla prima apertura dell'app installata porta al benvenuto (vedi lib/onboarding.ts). */
export function FirstRunRedirect() {
  const router = useRouter();
  useEffect(() => {
    const seen = hasSeenWelcome(window.localStorage);
    if (shouldShowWelcome({ standalone: isStandaloneDisplay(), seen })) {
      // Segnato subito: se l'utente torna indietro non viene rimandato in loop.
      markWelcomeSeen(window.localStorage);
      router.replace('/benvenuto');
    }
  }, [router]);
  return null;
}

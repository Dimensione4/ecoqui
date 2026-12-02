'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { buttonStyles } from '@/components/ui/button';
import { Link, useRouter } from '@/i18n/navigation';
import { getAuthProvider } from '@/lib/auth/session';

type State = 'working' | 'failed';

/** Pagina `/auth/callback`: completa il login (codice → token) e torna alla pagina di partenza. */
export function CallbackHandler() {
  const t = useTranslations('auth.callback');
  const router = useRouter();
  const [state, setState] = useState<State>('working');

  useEffect(() => {
    const provider = getAuthProvider();
    if (!provider) {
      // Login non configurato: nessuna callback da completare.
      Promise.resolve().then(() => setState('failed'));
      return;
    }
    let cancelled = false;
    provider
      .completeSignIn()
      // returnTo è già validato dal provider; replace evita di lasciare la callback nella cronologia.
      .then(({ returnTo }) => {
        if (!cancelled) router.replace(returnTo);
      })
      .catch(() => {
        if (!cancelled) setState('failed');
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (state === 'failed') {
    return (
      <div role="alert" className="flex flex-col items-center gap-4 text-center">
        <h1 className="type-headline-md text-on-surface">{t('errorTitle')}</h1>
        <p className="type-body-lg text-on-surface-variant">{t('error')}</p>
        <Link href="/accedi" className={buttonStyles({ size: 'lg' })}>
          {t('retry')}
        </Link>
      </div>
    );
  }
  return (
    <div role="status" className="flex flex-col items-center gap-4 text-center">
      <h1 className="type-headline-md text-on-surface">{t('title')}</h1>
      <p className="type-body-lg text-on-surface-variant">{t('working')}</p>
    </div>
  );
}

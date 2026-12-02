'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';
import { getAuthProvider, isAuthConfigured } from '@/lib/auth/session';
import { useAuthUser } from './useAuthUser';

export interface SignInPanelProps {
  /** Percorso interno già validato dove tornare dopo il login. */
  returnTo: string;
}

/**
 * Accesso con "Ecoqui ID" (Zitadel). Le credenziali si inseriscono solo sulla pagina del provider:
 * qui non c'è nessun campo email/password.
 */
export function SignInPanel({ returnTo }: SignInPanelProps) {
  const t = useTranslations('auth');
  const user = useAuthUser();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    const provider = getAuthProvider();
    if (!provider) return;
    setBusy(true);
    setFailed(false);
    try {
      await provider.signIn({ returnTo });
      // Il browser sta andando al provider: non serve altro.
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  if (user) {
    return (
      <Card level={2} className="flex w-full flex-col gap-4 p-6 text-center">
        <p role="status" className="type-body-lg text-on-surface">
          {t('alreadySignedIn', { name: user.name ?? user.email ?? '' })}
        </p>
        <Link href={returnTo} className={buttonStyles({ size: 'lg', fullWidth: true })}>
          {t('continue')}
        </Link>
      </Card>
    );
  }

  return (
    <Card level={2} className="flex w-full flex-col gap-4 p-6">
      <Button
        size="lg"
        fullWidth
        icon="login"
        loading={busy}
        disabled={!isAuthConfigured}
        aria-describedby={isAuthConfigured ? undefined : 'auth-status'}
        onClick={signIn}
      >
        {t('signIn')}
      </Button>
      {isAuthConfigured ? (
        <p className="text-center type-body-md text-on-surface-variant">{t('hint')}</p>
      ) : (
        <p id="auth-status" role="status" className="text-center type-body-lg text-on-surface">
          {t('notConfigured')}
        </p>
      )}
      <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-surface-container px-4 py-2 type-label-lg text-primary">
        <Icon name="shield" size="1.25rem" />
        {t('secure')}
      </p>
      {failed ? (
        <p role="alert" className="text-center type-body-lg text-error">
          {t('error')}
        </p>
      ) : null}
    </Card>
  );
}

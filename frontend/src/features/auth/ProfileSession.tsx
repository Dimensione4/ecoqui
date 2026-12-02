'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { getAuthProvider, isAuthConfigured } from '@/lib/auth/session';
import { useAuthUser } from './useAuthUser';

/** Parte dinamica del Profilo: dati dell'utente (da id_token) e logout, oppure invito ad accedere. */
export function ProfileSession() {
  const t = useTranslations('profile');
  const user = useAuthUser();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await getAuthProvider()?.signOut();
    } catch {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <Card level={2} className="flex w-full flex-col gap-4 p-6">
        <dl className="flex flex-col gap-3">
          <div>
            <dt className="type-label-lg text-on-surface-variant">{t('name')}</dt>
            <dd className="type-title-md text-on-surface">{user.name ?? t('unknown')}</dd>
          </div>
          <div>
            <dt className="type-label-lg text-on-surface-variant">{t('email')}</dt>
            <dd className="type-title-md break-all text-on-surface">{user.email ?? t('unknown')}</dd>
          </div>
        </dl>
        <Button variant="secondary" size="lg" icon="logout" loading={busy} onClick={signOut}>
          {t('logout')}
        </Button>
      </Card>
    );
  }

  return (
    <>
      <p className="type-body-lg text-on-surface-variant">{t('body')}</p>
      {isAuthConfigured ? (
        <Link href="/accedi" className={buttonStyles({ size: 'lg' })}>
          {t('cta')}
        </Link>
      ) : (
        <p role="status" className="type-body-lg text-on-surface">
          {t('notConfigured')}
        </p>
      )}
    </>
  );
}

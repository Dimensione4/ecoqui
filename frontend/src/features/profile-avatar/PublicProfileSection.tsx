'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuthUser } from '@/features/auth/useAuthUser';
import { PublicProfileForm } from './PublicProfileForm';
import { usePublicProfile } from './usePublicProfile';

/** Sezione "Il tuo profilo pubblico" per la pagina /profilo. Invisibile a chi non ha effettuato l'accesso. */
export function PublicProfileSection() {
  const user = useAuthUser();
  if (!user) return null;
  return <SignedInSection />;
}

function SignedInSection() {
  const t = useTranslations('publicProfile');
  const common = useTranslations('common');
  const { profile, status, saveStatus, save, reload } = usePublicProfile(true);
  return (
    <Card as="section" level={2} shape="square" aria-labelledby="public-profile-title" className="flex w-full flex-col gap-4">
      <h2 id="public-profile-title" className="type-headline-sm text-on-surface">
        {t('title')}
      </h2>
      {status === 'loading' ? (
        <p role="status" className="type-body-lg text-on-surface-variant">
          {common('loading')}
        </p>
      ) : status === 'error' || !profile ? (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="type-body-lg text-on-surface">{t('loadError')}</p>
          <Button variant="secondary" shape="square" icon="replay" onClick={reload}>
            {common('retry')}
          </Button>
        </div>
      ) : (
        <PublicProfileForm initial={profile} onSave={save} saveStatus={saveStatus} />
      )}
    </Card>
  );
}

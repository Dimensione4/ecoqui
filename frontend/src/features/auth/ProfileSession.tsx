'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ComingSoon } from '@/components/ui/coming-soon';
import { Icon, type IconName } from '@/components/ui/icon';
import { MunicipalityCard } from '@/features/centres/MunicipalityCard';
import { Link } from '@/i18n/navigation';
import { roleLevel } from '@/lib/auth/roles';
import { getAuthProvider, isAuthConfigured } from '@/lib/auth/session';
import { publicConfig } from '@/lib/config';
import { initialsOf } from './initials';
import { useAuthUser } from './useAuthUser';

const LINKS: ReadonlyArray<{ key: 'legal' | 'municipalities'; href: '/note-legali' | '/comuni'; icon: IconName }> =
  [
    { key: 'legal', href: '/note-legali', icon: 'policy' },
    { key: 'municipalities', href: '/comuni', icon: 'account_balance' },
  ];

/** Profilo: dati dell'utente (da id_token), ruolo, impostazioni e logout; oppure invito ad accedere. */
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

  const accountUrl = publicConfig.oidc ? `${publicConfig.oidc.authority}/ui/console/users/me` : null;
  const contactMail = publicConfig.contactEmail ? `mailto:${publicConfig.contactEmail}` : null;

  return (
    <div className="flex w-full flex-col gap-6">
      {user ? (
        <>
          <Card level={2} className="flex flex-col items-center gap-3 p-6 text-center">
            <span
              aria-hidden="true"
              className="grid size-20 place-items-center rounded-full bg-primary type-headline-md text-on-primary"
            >
              {initialsOf(user.name ?? user.email)}
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="type-headline-sm text-on-surface">{user.name ?? t('unknown')}</h2>
              <p className="type-body-md break-all text-on-surface-variant">
                {user.email ?? t('unknown')}
              </p>
            </div>
            <p className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-4 py-1 type-label-lg text-primary">
              <Icon name="eco" size="1.25rem" />
              {t(`role.${roleLevel(user.roles)}`)}
            </p>
          </Card>

          {roleLevel(user.roles) !== 'citizen' ? (
            <Link href="/comune" className={buttonStyles({ size: 'lg', fullWidth: true })}>
              <Icon name="dashboard" />
              {t('openMunicipality')}
            </Link>
          ) : null}

          <section aria-labelledby="identity-title" className="flex flex-col gap-3">
            <h2 id="identity-title" className="type-headline-sm text-on-surface">
              {t('identity.title')}
            </h2>
            <Card level={1} className="flex flex-col gap-3">
              <dl className="flex flex-col gap-3">
                <div>
                  <dt className="type-label-lg text-on-surface-variant">{t('name')}</dt>
                  <dd className="type-title-md text-on-surface">{user.name ?? t('unknown')}</dd>
                </div>
                <div>
                  <dt className="type-label-lg text-on-surface-variant">{t('email')}</dt>
                  <dd className="type-title-md break-all text-on-surface">
                    {user.email ?? t('unknown')}
                  </dd>
                </div>
              </dl>
              <p className="type-body-md text-on-surface-variant">{t('identity.managed')}</p>
              {accountUrl ? (
                <a
                  href={accountUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex touch-target items-center gap-1 type-title-md text-primary underline"
                >
                  {t('identity.manage')}
                  <Icon name="open_in_new" size="1.25rem" />
                </a>
              ) : null}
            </Card>
          </section>
        </>
      ) : (
        <Card level={2} className="flex flex-col gap-4 p-6">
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
        </Card>
      )}

      <MunicipalityCard />

      <section aria-labelledby="privacy-title" className="flex flex-col gap-3">
        <h2 id="privacy-title" className="type-headline-sm text-on-surface">
          {t('privacy.title')}
        </h2>
        <Card level={1}>
          <ul className="flex flex-col gap-2 type-body-lg text-on-surface">
            <li>{t('privacy.location')}</li>
            <li>{t('privacy.photos')}</li>
            <li>{t('privacy.name')}</li>
          </ul>
        </Card>
      </section>

      <section aria-labelledby="soon-title" className="flex flex-col gap-3">
        <h2 id="soon-title" className="type-headline-sm text-on-surface">
          {t('soon.title')}
        </h2>
        <ComingSoon icon="notifications" title={t('soon.notifications.title')} badge={t('soon.badge')}>
          {t('soon.notifications.body')}
        </ComingSoon>
        <ComingSoon icon="download" title={t('soon.export.title')} badge={t('soon.badge')}>
          {t('soon.export.body')}
        </ComingSoon>
        <ComingSoon icon="delete_forever" title={t('soon.delete.title')} badge={t('soon.badge')}>
          {t('soon.delete.body')}
          {contactMail ? (
            <>
              {' '}
              <a href={contactMail} className="font-bold text-primary underline">
                {t('soon.delete.contact')}
              </a>
            </>
          ) : null}
        </ComingSoon>
      </section>

      <nav aria-label={t('links.label')}>
        <ul className="flex flex-col gap-2">
          {LINKS.map((link) => (
            <li key={link.key}>
              <Link
                href={link.href}
                className="glass-1 flex touch-target items-center gap-3 rounded-lg p-3 type-title-md text-on-surface"
              >
                <Icon name={link.icon} className="text-primary" />
                <span className="flex-1">{t(`links.${link.key}`)}</span>
                <Icon name="chevron_right" className="text-on-surface-variant" />
              </Link>
            </li>
          ))}
          <li>
            <a
              href="https://github.com/Dimensione4/ecoqui"
              target="_blank"
              rel="noopener noreferrer"
              className="glass-1 flex touch-target items-center gap-3 rounded-lg p-3 type-title-md text-on-surface"
            >
              <Icon name="description" className="text-primary" />
              <span className="flex-1">{t('links.source')}</span>
              <Icon name="open_in_new" className="text-on-surface-variant" />
            </a>
          </li>
        </ul>
      </nav>

      {user ? (
        <Button variant="secondary" size="lg" icon="logout" loading={busy} onClick={signOut}>
          {t('logout')}
        </Button>
      ) : null}
    </div>
  );
}

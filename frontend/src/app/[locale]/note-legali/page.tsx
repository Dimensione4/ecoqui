import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppHeader } from '@/components/shell/AppHeader';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { publicConfig } from '@/lib/config';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

const TERMS = ['good', 'photos', 'hazard', 'authority', 'availability'] as const;
const PRIVACY = ['controller', 'data', 'location', 'retention', 'rights', 'storage'] as const;
const CREDITS = [
  { name: 'OpenStreetMap', href: 'https://www.openstreetmap.org/copyright', key: 'osm' },
  { name: 'Protomaps', href: 'https://protomaps.com', key: 'protomaps' },
  { name: 'EOX Sentinel-2 cloudless', href: 'https://s2maps.eu', key: 'eox' },
  { name: 'MapLibre GL JS', href: 'https://maplibre.org', key: 'maplibre' },
  { name: 'Material Icons', href: 'https://fonts.google.com/icons', key: 'icons' },
] as const;

const REPO_URL = 'https://github.com/Dimensione4/ecoqui';
const LICENSE_URL = 'https://polyformproject.org/licenses/noncommercial/1.0.0';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'legal' });
  return buildPageMetadata({
    locale,
    path: '/note-legali',
    title: t('pageTitle'),
    description: t('metaDescription'),
  });
}

export default async function LegalPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'legal' });
  const contact = publicConfig.contactEmail
    ? { href: `mailto:${publicConfig.contactEmail}`, label: publicConfig.contactEmail }
    : { href: 'https://dimensione4.it', label: 'dimensione4.it' };

  return (
    <>
      <AppHeader />
      <main id="main" className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-8 pb-16">
        <header className="flex flex-col gap-3">
          <p className="inline-flex w-fit items-center gap-2 rounded-full bg-secondary-container px-4 py-1 type-label-lg text-primary">
            <Icon name="verified" size="1.25rem" />
            {t('eyebrow')}
          </p>
          <h1 className="type-headline-lg-mobile text-on-surface">{t('title')}</h1>
          <p className="inline-flex items-center gap-2 type-body-md text-on-surface-variant">
            <Icon name="schedule" size="1.25rem" />
            {t('version')}
          </p>
          <nav aria-label={t('navLabel')}>
            <ul className="flex flex-wrap gap-2">
              {(['terms', 'privacy', 'license'] as const).map((id) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="inline-flex touch-target items-center rounded-full bg-surface-container-lowest px-4 type-label-lg text-primary shadow-sm"
                  >
                    {t(`nav.${id}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </header>

        <Card level={2} className="flex items-start gap-3">
          <Icon name="shield" className="mt-1 shrink-0 text-primary" />
          <div className="flex flex-col gap-1">
            <h2 className="type-title-md text-on-surface">{t('keyPoints.title')}</h2>
            <p className="type-body-lg text-on-surface-variant">{t('keyPoints.body')}</p>
          </div>
        </Card>

        <section id="terms" aria-labelledby="terms-title" className="flex scroll-mt-4 flex-col gap-4">
          <h2 id="terms-title" className="type-headline-md text-on-surface">
            {t('terms.title')}
          </h2>
          <ol className="flex flex-col gap-4">
            {TERMS.map((key, index) => (
              <li key={key}>
                <Card level={1} className="flex flex-col gap-1">
                  <h3 className="type-title-md text-on-surface">
                    {index + 1}. {t(`terms.items.${key}.title`)}
                  </h3>
                  <p className="type-body-lg text-on-surface-variant">
                    {t(`terms.items.${key}.body`)}
                  </p>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <section id="privacy" aria-labelledby="privacy-title" className="flex scroll-mt-4 flex-col gap-4">
          <h2 id="privacy-title" className="type-headline-md text-on-surface">
            {t('privacy.title')}
          </h2>
          <ol className="flex flex-col gap-4">
            {PRIVACY.map((key, index) => (
              <li key={key}>
                <Card level={1} className="flex flex-col gap-1">
                  <h3 className="type-title-md text-on-surface">
                    {String.fromCharCode(65 + index)}. {t(`privacy.items.${key}.title`)}
                  </h3>
                  <p className="type-body-lg text-on-surface-variant">
                    {t(`privacy.items.${key}.body`)}
                  </p>
                </Card>
              </li>
            ))}
          </ol>
          <p className="type-body-lg text-on-surface">
            {t('privacy.contact')}{' '}
            <a href={contact.href} className="font-bold text-primary underline">
              {contact.label}
            </a>
          </p>
        </section>

        <section id="license" aria-labelledby="license-title" className="flex scroll-mt-4 flex-col gap-4">
          <h2 id="license-title" className="type-headline-md text-on-surface">
            {t('license.title')}
          </h2>
          <Card level={1} className="flex flex-col gap-3">
            <p className="type-body-lg text-on-surface">
              {t.rich('license.body', {
                license: (chunks) => (
                  <a
                    href={LICENSE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-primary underline"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </p>
            <p className="type-body-lg text-on-surface-variant">{t('license.commercial')}</p>
            <p className="type-body-md text-on-surface-variant">
              Required Notice: Copyright (c) 2026 Dario Marco Bellini — Dimensione 4
              (https://dimensione4.it)
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex touch-target items-center gap-1 type-title-md text-primary underline"
            >
              {t('license.source')}
              <Icon name="open_in_new" size="1.25rem" />
            </a>
          </Card>

          <h3 className="type-title-md text-on-surface">{t('credits.title')}</h3>
          <ul className="flex flex-col gap-2">
            <li className="type-body-lg text-on-surface">{t('credits.author')}</li>
            {CREDITS.map((credit) => (
              <li key={credit.key} className="type-body-lg text-on-surface">
                <a
                  href={credit.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-primary underline"
                >
                  {credit.name}
                </a>
                : {t(`credits.items.${credit.key}`)}
              </li>
            ))}
          </ul>
        </section>

        <Link href="/" className="inline-flex touch-target items-center gap-2 type-title-md text-primary">
          <Icon name="arrow_back" />
          {t('back')}
        </Link>
      </main>
    </>
  );
}

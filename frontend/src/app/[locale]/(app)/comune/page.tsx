import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { MunicipalityDashboard } from '@/features/municipality/MunicipalityDashboard';
import { resolveLocale } from '@/i18n/params';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'municipality' });
  const meta = await getTranslations({ locale, namespace: 'meta' });
  return buildPageMetadata({
    locale,
    path: '/comune',
    title: t('pageTitle'),
    description: meta('description'),
    noIndex: true, // area riservata
  });
}

export default async function MunicipalityPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'municipality' });
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-nav-clearance">
      <header className="flex flex-col gap-2">
        <p className="w-fit rounded-full bg-secondary-container px-4 py-1 type-label-lg text-primary">
          {t('eyebrow')}
        </p>
        <h1 className="type-headline-md text-on-surface">{t('title')}</h1>
        <p className="type-body-lg text-on-surface-variant">{t('lead')}</p>
      </header>
      <MunicipalityDashboard />
    </div>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { JsonLd } from '@/components/JsonLd';
import { HomeScreen } from '@/features/map/HomeScreen';
import { resolveLocale } from '@/i18n/params';
import { organizationJsonLd, webApplicationJsonLd } from '@/lib/seo/json-ld';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'meta' });
  return buildPageMetadata({
    locale,
    path: '/',
    title: t('homeTitle'),
    description: t('description'),
    absoluteTitle: true,
  });
}

export default async function HomePage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'map' });
  const meta = await getTranslations({ locale, namespace: 'meta' });

  return (
    <>
      <h1 className="sr-only">{t('title')}</h1>
      <JsonLd data={organizationJsonLd(meta('description'))} />
      <JsonLd
        data={webApplicationJsonLd({ description: meta('description'), inLanguage: locale })}
      />
      <HomeScreen />
    </>
  );
}

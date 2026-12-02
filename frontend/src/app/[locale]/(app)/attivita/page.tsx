import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { buttonStyles } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'activity' });
  const meta = await getTranslations({ locale, namespace: 'meta' });
  return buildPageMetadata({
    locale,
    path: '/attivita',
    title: t('pageTitle'),
    description: meta('description'),
    noIndex: true,
  });
}

export default async function Page({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'activity' });
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 px-4 pt-6 pb-nav-clearance">
      <h1 className="type-headline-md text-on-surface">{t('title')}</h1>
      <p className="type-body-lg text-on-surface-variant">{t('empty')}</p>
      <Link href="/segnala" className={buttonStyles({ size: 'lg' })}>
        {t('cta')}
      </Link>
    </div>
  );
}

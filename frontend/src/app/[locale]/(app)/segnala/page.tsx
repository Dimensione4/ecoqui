import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ReportWizard } from '@/features/report/ReportWizard';
import { resolveLocale } from '@/i18n/params';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'report' });
  const meta = await getTranslations({ locale, namespace: 'meta' });
  return buildPageMetadata({
    locale,
    path: '/segnala',
    title: t('pageTitle'),
    description: meta('description'),
    noIndex: true, // schermata d'uso dell'app
  });
}

export default async function ReportPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'report' });
  return (
    <div className="mx-auto w-full max-w-xl px-4 pt-6 pb-nav-clearance">
      <h1 className="mb-4 type-label-lg tracking-wide text-on-surface-variant uppercase">
        {t('pageTitle')}
      </h1>
      <ReportWizard />
    </div>
  );
}

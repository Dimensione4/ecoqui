import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { JsonLd } from '@/components/JsonLd';
import { AppHeader } from '@/components/shell/AppHeader';
import { buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { publicConfig } from '@/lib/config';
import { faqJsonLd } from '@/lib/seo/json-ld';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

const FEATURES: ReadonlyArray<{ key: string; icon: IconName }> = [
  { key: 'classified', icon: 'recycling' },
  { key: 'priority', icon: 'bolt' },
  { key: 'safe', icon: 'shield' },
  { key: 'volunteers', icon: 'volunteer_activism' },
  { key: 'open', icon: 'map' },
  { key: 'privacy', icon: 'lock' },
];
const STEPS = ['one', 'two', 'three'] as const;
const COMPARE = ['report', 'triage', 'hazard', 'volunteers', 'proof'] as const;
const FAQ = ['cost', 'privacy', 'hazard', 'install', 'maps'] as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'comuni' });
  return buildPageMetadata({
    locale,
    path: '/comuni',
    title: t('pageTitle'),
    description: t('metaDescription'),
  });
}

export default async function MunicipalitiesPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'comuni' });
  const mailto = publicConfig.contactEmail
    ? `mailto:${publicConfig.contactEmail}?subject=${encodeURIComponent(t('pageTitle'))}`
    : undefined;

  return (
    <>
      <AppHeader />
      <JsonLd
        data={faqJsonLd(
          FAQ.map((id) => ({ question: t(`faq.${id}.q`), answer: t(`faq.${id}.a`) })),
        )}
      />
      <main
        id="main"
        className="mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 py-10 tablet:px-8 pb-24"
      >
        <section className="flex flex-col items-start gap-5">
          <p className="rounded-full bg-secondary-container px-4 py-1 type-label-lg text-primary">
            {t('eyebrow')}
          </p>
          <h1 className="type-headline-lg-mobile text-on-surface tablet:type-display-lg">
            {t('title')}
          </h1>
          <p className="max-w-2xl type-body-lg text-on-surface-variant">{t('lead')}</p>
          <p className="type-title-md text-primary">{t('pilot')}</p>
          <div className="flex flex-col gap-2">
            {mailto ? (
              <a href={mailto} className={buttonStyles({ size: 'lg' })}>
                {t('cta')}
              </a>
            ) : (
              <Link href="/" className={buttonStyles({ size: 'lg' })}>
                {t('ctaFallback')}
              </Link>
            )}
            {mailto ? <p className="type-body-md text-on-surface-variant">{t('ctaHint')}</p> : null}
          </div>
        </section>

        <section aria-labelledby="features-title" className="flex flex-col gap-6">
          <h2 id="features-title" className="type-headline-md text-on-surface">
            {t('featuresTitle')}
          </h2>
          <ul className="grid gap-4 tablet:grid-cols-2 desktop:grid-cols-3">
            {FEATURES.map(({ key, icon }) => (
              <Card as="li" key={key} level={2} className="flex flex-col gap-2 p-6">
                <Icon name={icon} size="2rem" className="text-primary" />
                <h3 className="type-headline-sm text-on-surface">{t(`features.${key}.title`)}</h3>
                <p className="type-body-lg text-on-surface-variant">{t(`features.${key}.body`)}</p>
              </Card>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how-title" className="flex flex-col gap-6">
          <h2 id="how-title" className="type-headline-md text-on-surface">
            {t('howTitle')}
          </h2>
          <ol className="grid gap-4 tablet:grid-cols-3">
            {STEPS.map((id, index) => (
              <Card as="li" key={id} level={1} className="flex flex-col gap-2 p-6">
                <span
                  aria-hidden="true"
                  className="grid size-10 place-items-center rounded-full bg-primary type-title-md text-on-primary"
                >
                  {index + 1}
                </span>
                <h3 className="type-headline-sm text-on-surface">{t(`how.${id}.title`)}</h3>
                <p className="type-body-lg text-on-surface-variant">{t(`how.${id}.body`)}</p>
              </Card>
            ))}
          </ol>
        </section>

        <section aria-labelledby="compare-title" className="flex flex-col gap-6">
          <h2 id="compare-title" className="type-headline-md text-on-surface">
            {t('compareTitle')}
          </h2>
          <ul className="flex flex-col gap-3">
            {COMPARE.map((id) => (
              <Card as="li" key={id} level={1} className="grid gap-3 p-6 tablet:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <p className="type-label-lg text-on-surface-variant">{t('compareToday')}</p>
                  <p className="type-body-lg text-on-surface">{t(`compare.${id}.today`)}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <p className="type-label-lg text-primary">{t('compareEcoqui')}</p>
                  <p className="type-body-lg text-on-surface">{t(`compare.${id}.ecoqui`)}</p>
                </div>
              </Card>
            ))}
          </ul>
        </section>

        <section aria-labelledby="soon-title" className="flex flex-col gap-3">
          <h2 id="soon-title" className="type-headline-md text-on-surface">
            {t('soonTitle')}
          </h2>
          <p className="type-body-lg text-on-surface-variant">{t('soonBody')}</p>
        </section>

        <section aria-labelledby="faq-title" className="flex flex-col gap-4">
          <h2 id="faq-title" className="type-headline-md text-on-surface">
            {t('faqTitle')}
          </h2>
          <div className="flex flex-col gap-3">
            {FAQ.map((id) => (
              <details key={id} className="glass-1 group rounded-lg p-4">
                <summary className="flex cursor-pointer touch-target items-center justify-between gap-3 type-title-md text-on-surface">
                  {t(`faq.${id}.q`)}
                  <Icon
                    name="expand_more"
                    className="shrink-0 transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="mt-2 type-body-lg text-on-surface-variant">{t(`faq.${id}.a`)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}

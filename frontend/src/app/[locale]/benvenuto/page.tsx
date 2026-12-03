import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Icon3D, type Icon3DName } from '@/components/ui/icon3d';
import { LogoMark } from '@/components/ui/logo';
import { StartButton } from '@/features/welcome/StartButton';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

const STEPS: ReadonlyArray<{ key: 'report' | 'clean' | 'proof'; illustration: Icon3DName; soon?: boolean }> =
  [
    { key: 'report', illustration: 'camera' },
    { key: 'clean', illustration: 'cleanup', soon: true },
    { key: 'proof', illustration: 'verified' },
  ];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'welcome' });
  const meta = await getTranslations({ locale, namespace: 'meta' });
  return buildPageMetadata({
    locale,
    path: '/benvenuto',
    title: t('pageTitle'),
    description: meta('description'),
    noIndex: true, // schermata di prima apertura dell'app
  });
}

export default async function WelcomePage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'welcome' });
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center gap-8 px-4 pt-10 pb-10 pt-safe"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="grid size-32 place-items-center rounded-full bg-white shadow-lg">
          <LogoMark size={80} />
        </div>
        <h1 className="type-display-lg text-primary">Ecoqui</h1>
        <p className="type-title-md text-on-surface-variant">{t('tagline')}</p>
      </div>

      <ol className="flex w-full flex-col gap-3">
        {STEPS.map((step, index) => (
          <li key={step.key}>
            <Card level={2} className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="grid size-16 shrink-0 place-items-center rounded-md bg-brand-mint-wash ring-1 ring-primary/10"
              >
                <Icon3D name={step.illustration} size={48} />
              </span>
              <div className="flex flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="type-title-md text-on-surface">
                    {index + 1}. {t(`steps.${step.key}.title`)}
                  </h2>
                  {step.soon ? (
                    <span className="rounded-full bg-tertiary-container px-3 py-1 type-label-lg text-on-tertiary-container">
                      {t('soon')}
                    </span>
                  ) : null}
                </div>
                <p className="type-body-lg text-on-surface-variant">
                  {t(`steps.${step.key}.body`)}
                </p>
              </div>
            </Card>
          </li>
        ))}
      </ol>

      <div className="flex w-full flex-col items-center gap-4">
        <StartButton>{t('start')}</StartButton>
        <p className="type-body-lg text-on-surface-variant">
          {t('haveAccount')}{' '}
          <Link href="/accedi" className="touch-target font-bold text-primary underline">
            {t('signIn')}
          </Link>
        </p>
        <Link
          href="/note-legali"
          className="inline-flex touch-target items-center gap-2 type-label-lg text-on-surface-variant"
        >
          <Icon name="shield" size="1.25rem" />
          {t('openAndPrivate')}
        </Link>
      </div>
    </main>
  );
}

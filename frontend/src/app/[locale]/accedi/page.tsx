import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppHeader } from '@/components/shell/AppHeader';
import { LogoMark } from '@/components/ui/logo';
import { AuthForm } from '@/features/auth/AuthForm';
import { resolveLocale } from '@/i18n/params';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'auth' });
  const meta = await getTranslations({ locale, namespace: 'meta' });
  return buildPageMetadata({
    locale,
    path: '/accedi',
    title: t('pageTitle'),
    description: meta('description'),
    noIndex: true,
  });
}

export default async function SignInPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'auth' });
  return (
    <>
      <AppHeader />
      <main
        id="main"
        className="mx-auto flex w-full max-w-md flex-col items-center gap-8 px-4 py-10"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="grid size-24 place-items-center rounded-full bg-white shadow-lg">
            <LogoMark size={56} />
          </div>
          <h1 className="type-headline-lg-mobile text-on-surface">{t('title')}</h1>
          <p className="type-body-lg text-on-surface-variant">{t('subtitle')}</p>
        </div>
        <AuthForm />
      </main>
    </>
  );
}

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppHeader } from '@/components/shell/AppHeader';
import { LogoMark } from '@/components/ui/logo';
import { SignInPanel } from '@/features/auth/SignInPanel';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import { sanitizeReturnTo } from '@/lib/auth/return-to';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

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

export default async function SignInPage({ params, searchParams }: Props) {
  const locale = await resolveLocale(params);
  const { returnTo } = await searchParams;
  // Solo percorsi interni: un returnTo esterno o strano diventa "/".
  const safeReturnTo = sanitizeReturnTo(Array.isArray(returnTo) ? returnTo[0] : returnTo);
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
        <SignInPanel returnTo={safeReturnTo} />
        <p className="text-center type-body-md text-on-surface-variant">
          {t.rich('terms', {
            legal: (chunks) => (
              <Link href="/note-legali" className="font-bold text-primary underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </main>
    </>
  );
}

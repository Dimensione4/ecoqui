import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CallbackHandler } from '@/features/auth/CallbackHandler';
import { resolveLocale } from '@/i18n/params';
import { buildPageMetadata } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: 'auth.callback' });
  const meta = await getTranslations({ locale, namespace: 'meta' });
  return {
    ...buildPageMetadata({
      locale,
      path: '/auth/callback',
      title: t('title'),
      description: meta('description'),
      noIndex: true,
    }),
    // Nella URL c'è il codice di autorizzazione: mai nel Referer verso altri siti.
    referrer: 'no-referrer',
  };
}

export default function AuthCallbackPage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md items-center px-4 py-10">
      <div className="w-full">
        <CallbackHandler />
      </div>
    </main>
  );
}

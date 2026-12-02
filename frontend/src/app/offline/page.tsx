import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { buttonStyles } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { LogoMark } from '@/components/ui/logo';

/** Pagina mostrata dal service worker quando manca la rete e la pagina richiesta non è in cache. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: 'it', namespace: 'offline' });
  return { title: t('pageTitle'), robots: { index: false, follow: false } };
}

export default async function OfflinePage() {
  const t = await getTranslations({ locale: 'it', namespace: 'offline' });
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center"
    >
      <LogoMark size={72} />
      <Icon name="cloud_off" size="3rem" className="text-on-surface-variant" />
      <h1 className="type-headline-lg-mobile text-on-surface">{t('title')}</h1>
      <p className="type-body-lg text-on-surface-variant">{t('body')}</p>
      {/*
        Volutamente un <a> e non <Link>: offline serve una navigazione completa, che passa dal
        service worker e dalla rete; con Link il router client riuserebbe lo stato già in memoria.
      */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- ricarica completa voluta */}
      <a href="/" className={buttonStyles({ size: 'lg' })}>
        {t('retry')}
      </a>
    </main>
  );
}

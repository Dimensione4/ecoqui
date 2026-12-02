import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { connection } from 'next/server';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { publicConfig } from '@/lib/config';
import './globals.css';

// Self-hosted da next/font: nessuna richiesta a Google a runtime. Le variabili alimentano --font-display / --font-body.
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta');
  return {
    metadataBase: new URL(publicConfig.siteUrl),
    applicationName: 'Ecoqui',
    title: { default: t('homeTitle'), template: '%s · Ecoqui' },
    description: t('description'),
    formatDetection: { telephone: false, email: false, address: false },
    appleWebApp: { capable: true, title: 'Ecoqui', statusBarStyle: 'default' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1, // niente maximumScale: lo zoom resta libero (accessibilità)
  viewportFit: 'cover',
  themeColor: '#137333',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // La CSP usa un nonce per richiesta (src/proxy.ts): le pagine vanno renderizzate a ogni richiesta.
  await connection();
  const locale = await getLocale();
  const t = await getTranslations('common');

  return (
    <html lang={locale} className={`${jakarta.variable} ${inter.variable}`}>
      <body>
        <div className="app-backdrop" aria-hidden="true" />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-5 focus:py-3 focus:text-on-primary"
        >
          {t('skipToContent')}
        </a>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}

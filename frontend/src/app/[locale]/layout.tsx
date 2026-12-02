import { setRequestLocale } from 'next-intl/server';
import { resolveLocale } from '@/i18n/params';

/** Valida il segmento [locale] (sconosciuto → 404). <html> e il provider i18n stanno nel layout radice. */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = await resolveLocale(params);
  setRequestLocale(locale);
  return children;
}

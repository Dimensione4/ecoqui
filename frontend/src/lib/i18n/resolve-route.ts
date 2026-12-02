import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/routing';

export type LocaleRoute =
  | { kind: 'next'; locale: Locale }
  | { kind: 'rewrite'; locale: Locale; pathname: string }
  | { kind: 'redirect'; pathname: string };

/** Percorsi fuori dalla struttura [locale]: restano così, in italiano. */
const LOCALE_FREE_PATHS = new Set(['/offline']);

/**
 * Decide come trattare un percorso con `localePrefix: 'as-needed'`:
 *  - "/foo"      → riscritto internamente in "/it/foo" (URL pulito per l'italiano)
 *  - "/en/foo"   → così com'è (inglese)
 *  - "/it/foo"   → redirect a "/foo" (un solo URL canonico per pagina)
 */
export function resolveLocaleRoute(pathname: string): LocaleRoute {
  const defaultLocale = DEFAULT_LOCALE;
  if (LOCALE_FREE_PATHS.has(pathname)) return { kind: 'next', locale: defaultLocale };

  for (const locale of LOCALES) {
    if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
      if (locale === defaultLocale) {
        const rest = pathname.slice(`/${locale}`.length);
        return { kind: 'redirect', pathname: rest === '' ? '/' : rest };
      }
      return { kind: 'next', locale };
    }
  }
  return {
    kind: 'rewrite',
    locale: defaultLocale,
    pathname: pathname === '/' ? `/${defaultLocale}` : `/${defaultLocale}${pathname}`,
  };
}

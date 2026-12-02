import type { MetadataRoute } from 'next';
import { LOCALES } from '@/i18n/routing';
import { absoluteUrl } from '@/lib/seo/site';

/**
 * Pagine pubbliche e indicizzabili. Le pagine di dettaglio delle segnalazioni verranno aggiunte
 * quando l'API avrà un endpoint di elenco paginato (oggi c'è solo la ricerca per vicinanza).
 */
const PAGES = [
  { path: '/', priority: 1, changeFrequency: 'daily' as const },
  { path: '/comuni', priority: 0.8, changeFrequency: 'monthly' as const },
  { path: '/note-legali', priority: 0.3, changeFrequency: 'yearly' as const },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap(({ path, priority, changeFrequency }) =>
    LOCALES.map((locale) => ({
      url: absoluteUrl(locale, path),
      changeFrequency,
      priority,
      alternates: {
        languages: Object.fromEntries(LOCALES.map((l) => [l, absoluteUrl(l, path)])),
      },
    })),
  );
}

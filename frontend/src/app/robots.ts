import type { MetadataRoute } from 'next';
import { LOCALES } from '@/i18n/routing';
import { publicConfig } from '@/lib/config';
import { localizedPath } from '@/lib/seo/site';

/** Schermate d'uso dell'app, senza valore per i motori di ricerca. */
const APP_ONLY = [
  '/segnala',
  '/accedi',
  '/attivita',
  '/profilo',
  '/comune',
  '/benvenuto',
  '/auth/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/offline',
          ...LOCALES.flatMap((l) => APP_ONLY.map((p) => localizedPath(l, p))),
        ],
      },
    ],
    sitemap: `${publicConfig.siteUrl}/sitemap.xml`,
    host: publicConfig.siteUrl,
  };
}

import type { Metadata } from 'next';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/routing';
import { publicConfig } from '@/lib/config';

export const SITE_NAME = 'Ecoqui';
export const OG_SIZE = { width: 1200, height: 630 } as const;

const OG_LOCALE: Record<Locale, string> = { it: 'it_IT', en: 'en_GB' };

/** "/" per l'italiano, "/en" per l'inglese; `path` inizia con "/" (o è vuoto). */
export function localizedPath(locale: Locale, path: string): string {
  const clean = path === '/' ? '' : path;
  const prefix = locale === DEFAULT_LOCALE ? '' : `/${locale}`;
  return `${prefix}${clean}` || '/';
}

export function absoluteUrl(locale: Locale, path: string): string {
  const p = localizedPath(locale, path);
  return `${publicConfig.siteUrl}${p}`;
}

export function alternatesFor(locale: Locale, path: string): NonNullable<Metadata['alternates']> {
  return {
    canonical: absoluteUrl(locale, path),
    languages: {
      it: absoluteUrl('it', path),
      en: absoluteUrl('en', path),
      'x-default': absoluteUrl(DEFAULT_LOCALE, path),
    },
  };
}

export interface PageMetadataInput {
  locale: Locale;
  path: string;
  title: string;
  description: string;
  /** Se true il titolo non riceve il suffisso "· Ecoqui". */
  absoluteTitle?: boolean;
  noIndex?: boolean;
}

export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const { locale, path, title, description, absoluteTitle, noIndex } = input;
  const url = absoluteUrl(locale, path);
  const image = {
    url: `${publicConfig.siteUrl}/opengraph-image`,
    ...OG_SIZE,
    alt: SITE_NAME,
  };
  const fullTitle = absoluteTitle ? title : `${title} · ${SITE_NAME}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: alternatesFor(locale, path),
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: OG_LOCALE[locale],
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
      url,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [image.url],
    },
    robots: noIndex ? { index: false, follow: false } : { index: true, follow: true },
  };
}

/** Taglia un testo (dell'utente) a `max` caratteri su un confine di parola, per le meta description. */
export function truncate(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

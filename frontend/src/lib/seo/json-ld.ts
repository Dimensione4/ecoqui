import { publicConfig } from '@/lib/config';
import { SITE_NAME } from './site';

/**
 * Serializza un oggetto JSON-LD in modo sicuro dentro <script type="application/ld+json">:
 * i caratteri che potrebbero chiudere il tag o rompere il parser vengono resi come escape unicode.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function organizationJsonLd(description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: publicConfig.siteUrl,
    logo: `${publicConfig.siteUrl}/icons/icon-512.png`,
    description,
  };
}

export function webApplicationJsonLd(input: { description: string; inLanguage: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: SITE_NAME,
    url: publicConfig.siteUrl,
    description: input.description,
    inLanguage: input.inLanguage,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
  };
}

export function faqJsonLd(items: ReadonlyArray<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}

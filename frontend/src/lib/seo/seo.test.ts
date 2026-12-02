import { describe, expect, it } from 'vitest';
import { faqJsonLd, organizationJsonLd, serializeJsonLd, webApplicationJsonLd } from './json-ld';
import { absoluteUrl, alternatesFor, buildPageMetadata, localizedPath, truncate } from './site';

describe('URL localizzati', () => {
  it("l'italiano non ha prefisso, l'inglese sì", () => {
    expect(localizedPath('it', '/')).toBe('/');
    expect(localizedPath('it', '/comuni')).toBe('/comuni');
    expect(localizedPath('en', '/')).toBe('/en');
    expect(localizedPath('en', '/comuni')).toBe('/en/comuni');
  });

  it("absoluteUrl parte dall'URL del sito", () => {
    expect(absoluteUrl('it', '/comuni')).toMatch(/^https?:\/\/[^/]+\/comuni$/);
    expect(absoluteUrl('en', '/comuni')).toMatch(/\/en\/comuni$/);
  });
});

describe('metadata', () => {
  it("alternates: canonical + hreflang it/en + x-default sull'italiano", () => {
    const alternates = alternatesFor('en', '/comuni');
    expect(alternates.canonical).toMatch(/\/en\/comuni$/);
    const languages = alternates.languages as Record<string, string>;
    expect(languages.it).toMatch(/\/comuni$/);
    expect(languages.en).toMatch(/\/en\/comuni$/);
    expect(languages['x-default']).toBe(languages.it);
  });

  it('buildPageMetadata: Open Graph, Twitter e robots', () => {
    const meta = buildPageMetadata({
      locale: 'it',
      path: '/comuni',
      title: 'Ecoqui per i Comuni',
      description: 'Desc',
    });
    expect(meta.title).toBe('Ecoqui per i Comuni');
    expect(meta.description).toBe('Desc');
    expect(meta.openGraph).toMatchObject({
      type: 'website',
      siteName: 'Ecoqui',
      locale: 'it_IT',
      title: 'Ecoqui per i Comuni · Ecoqui',
    });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
    expect(meta.robots).toEqual({ index: true, follow: true });
  });

  it('titolo assoluto (senza suffisso) e noindex', () => {
    const meta = buildPageMetadata({
      locale: 'it',
      path: '/',
      title: 'Home',
      description: 'd',
      absoluteTitle: true,
      noIndex: true,
    });
    expect(meta.title).toEqual({ absolute: 'Home' });
    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it('truncate taglia su un confine di parola e collassa gli spazi', () => {
    expect(truncate('  poche   parole  ')).toBe('poche parole');
    const long = 'parola '.repeat(60);
    const cut = truncate(long, 50);
    expect(cut.length).toBeLessThanOrEqual(50);
    expect(cut.endsWith('…')).toBe(true);
  });
});

describe('JSON-LD', () => {
  it('serializeJsonLd non può chiudere il tag <script> né rompere il parser', () => {
    const hostile = { name: '</script><script>alert(1)</script>', note: 'a & b\u2028c' };
    const out = serializeJsonLd(hostile);
    expect(out).not.toContain('</script>');
    expect(out).not.toContain('<');
    expect(out).not.toContain('\u2028');
    expect(JSON.parse(out)).toEqual(hostile);
  });

  it('Organization e WebApplication hanno i tipi schema.org', () => {
    expect(organizationJsonLd('d')).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Ecoqui',
    });
    expect(webApplicationJsonLd({ description: 'd', inLanguage: 'it' })).toMatchObject({
      '@type': 'WebApplication',
      applicationCategory: 'UtilitiesApplication',
      inLanguage: 'it',
    });
  });

  it('FAQPage elenca domande e risposte', () => {
    const faq = faqJsonLd([{ question: 'Q1?', answer: 'A1' }]);
    expect(faq['@type']).toBe('FAQPage');
    expect(faq.mainEntity[0]).toMatchObject({
      '@type': 'Question',
      name: 'Q1?',
      acceptedAnswer: { '@type': 'Answer', text: 'A1' },
    });
  });
});

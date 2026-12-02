import { describe, expect, it } from 'vitest';
import { resolveLocaleRoute } from './resolve-route';

describe('resolveLocaleRoute', () => {
  it("riscrive i percorsi senza prefisso sull'italiano", () => {
    expect(resolveLocaleRoute('/')).toEqual({ kind: 'rewrite', locale: 'it', pathname: '/it' });
    expect(resolveLocaleRoute('/comuni')).toEqual({
      kind: 'rewrite',
      locale: 'it',
      pathname: '/it/comuni',
    });
    expect(resolveLocaleRoute('/segnalazioni/abc')).toEqual({
      kind: 'rewrite',
      locale: 'it',
      pathname: '/it/segnalazioni/abc',
    });
  });

  it("lascia passare l'inglese con prefisso", () => {
    expect(resolveLocaleRoute('/en')).toEqual({ kind: 'next', locale: 'en' });
    expect(resolveLocaleRoute('/en/comuni')).toEqual({ kind: 'next', locale: 'en' });
  });

  it("porta /it/... all'URL canonico senza prefisso", () => {
    expect(resolveLocaleRoute('/it')).toEqual({ kind: 'redirect', pathname: '/' });
    expect(resolveLocaleRoute('/it/comuni')).toEqual({ kind: 'redirect', pathname: '/comuni' });
  });

  it('non confonde percorsi che iniziano con le stesse lettere', () => {
    expect(resolveLocaleRoute('/entrata')).toMatchObject({
      kind: 'rewrite',
      pathname: '/it/entrata',
    });
    expect(resolveLocaleRoute('/italia')).toMatchObject({
      kind: 'rewrite',
      pathname: '/it/italia',
    });
  });

  it('/offline resta fuori dalla struttura [locale]', () => {
    expect(resolveLocaleRoute('/offline')).toEqual({ kind: 'next', locale: 'it' });
  });
});

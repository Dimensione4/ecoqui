import { describe, expect, it } from 'vitest';
import { absoluteTilesUrl, DEV_API_URL, resolvePublicConfig, type RawPublicEnv } from './config';

const EMPTY: RawPublicEnv = {
  NEXT_PUBLIC_SITE_URL: undefined,
  NEXT_PUBLIC_API_URL: undefined,
  NEXT_PUBLIC_MEDIA_URL: undefined,
  NEXT_PUBLIC_PMTILES_URL: undefined,
  NEXT_PUBLIC_GLYPHS_URL: undefined,
  NEXT_PUBLIC_ORTHO_TILES_URL: undefined,
  NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH: undefined,
  NEXT_PUBLIC_CONTACT_EMAIL: undefined,
  NEXT_PUBLIC_OIDC_ISSUER: undefined,
  NEXT_PUBLIC_OIDC_CLIENT_ID: undefined,
  NEXT_PUBLIC_OIDC_SCOPE: undefined,
  NEXT_PUBLIC_OIDC_AUDIENCE: undefined,
  NEXT_PUBLIC_OIDC_PROJECT_ID: undefined,
};

describe('configurazione pubblica', () => {
  it('in sviluppo e nei test usa i default su localhost', () => {
    expect(resolvePublicConfig(EMPTY, 'development').apiUrl).toBe(DEV_API_URL);
    expect(resolvePublicConfig(EMPTY, 'test').siteUrl).toBe('http://localhost:3000');
  });

  it('in produzione senza NEXT_PUBLIC_API_URL fallisce con un messaggio chiaro', () => {
    const env = { ...EMPTY, NEXT_PUBLIC_SITE_URL: 'https://ecoqui.example' };
    expect(() => resolvePublicConfig(env, 'production')).toThrow();
    try {
      resolvePublicConfig(env, 'production');
    } catch (error) {
      expect(String(error)).toContain('NEXT_PUBLIC_API_URL');
    }
  });

  it('in produzione senza NEXT_PUBLIC_SITE_URL fallisce', () => {
    const env = { ...EMPTY, NEXT_PUBLIC_API_URL: 'https://api.ecoqui.example' };
    expect(() => resolvePublicConfig(env, 'production')).toThrow();
  });

  it('una variabile vuota o di soli spazi vale come mancante', () => {
    const env = { ...EMPTY, NEXT_PUBLIC_API_URL: '   ', NEXT_PUBLIC_SITE_URL: 'https://x.example' };
    expect(() => resolvePublicConfig(env, 'production')).toThrow();
  });

  it('in produzione con le variabili impostate le usa, senza slash finale', () => {
    const config = resolvePublicConfig(
      {
        ...EMPTY,
        NEXT_PUBLIC_API_URL: 'https://api.ecoqui.example/',
        NEXT_PUBLIC_SITE_URL: 'https://ecoqui.example//',
      },
      'production',
    );
    expect(config.apiUrl).toBe('https://api.ecoqui.example');
    expect(config.siteUrl).toBe('https://ecoqui.example');
  });
});

describe('absoluteTilesUrl', () => {
  it("risolve il file di tile locale sull'origine della pagina", () => {
    expect(absoluteTilesUrl('/tiles/ecoqui.pmtiles', 'https://ecoqui.it')).toBe(
      'https://ecoqui.it/tiles/ecoqui.pmtiles',
    );
  });

  it('lascia invariati gli URL già assoluti', () => {
    const url = 'https://cdn.example.org/italia.pmtiles';
    expect(absoluteTilesUrl(url, 'https://ecoqui.it')).toBe(url);
  });

  it('senza variabili OIDC il login risulta non configurato (null), senza errori', () => {
    expect(resolvePublicConfig(EMPTY, 'development').oidc).toBeNull();
    const env = {
      ...EMPTY,
      NEXT_PUBLIC_API_URL: 'https://a.example',
      NEXT_PUBLIC_SITE_URL: 'https://s.example',
    };
    expect(resolvePublicConfig(env, 'production').oidc).toBeNull();
  });

  it('con issuer e client id costruisce la configurazione OIDC', () => {
    const config = resolvePublicConfig(
      {
        ...EMPTY,
        NEXT_PUBLIC_SITE_URL: 'https://ecoqui.example',
        NEXT_PUBLIC_API_URL: 'https://api.ecoqui.example',
        NEXT_PUBLIC_OIDC_ISSUER: 'https://auth.dimensione4.it/',
        NEXT_PUBLIC_OIDC_CLIENT_ID: '123@ecoqui',
      },
      'production',
    );
    expect(config.oidc?.authority).toBe('https://auth.dimensione4.it');
    expect(config.oidc?.redirectUri).toBe('https://ecoqui.example/auth/callback');
  });
});

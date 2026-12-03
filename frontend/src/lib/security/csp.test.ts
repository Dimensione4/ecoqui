import { describe, expect, it } from 'vitest';
import { ARCGIS_IMAGERY_URL } from '@/lib/config';
import { buildCsp, originOf, type CspOptions } from './csp';

const base: CspOptions = {
  nonce: 'abc123',
  isDev: false,
  apiUrl: 'https://api.ecoqui.test',
  pmtilesUrl: 'https://tiles.example.org/it.pmtiles',
  glyphsUrl: 'https://fonts.example.org/fonts/{fontstack}/{range}.pbf',
  orthoTilesUrl: 'https://sat.example.org/tiles/{z}/{y}/{x}.jpg',
};

const directive = (csp: string, name: string) =>
  csp
    .split('; ')
    .find((d) => d.startsWith(`${name} `))
    ?.split(' ')
    .slice(1) ?? [];

describe('buildCsp', () => {
  it('usa il nonce e strict-dynamic per gli script, senza unsafe-inline/eval in produzione', () => {
    const scripts = directive(buildCsp(base), 'script-src');
    expect(scripts).toContain("'nonce-abc123'");
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it('vieta frame, oggetti e base-uri esterni', () => {
    const csp = buildCsp(base);
    expect(directive(csp, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(csp, 'object-src')).toEqual(["'none'"]);
    expect(directive(csp, 'base-uri')).toEqual(["'self'"]);
    expect(directive(csp, 'form-action')).toEqual(["'self'"]);
  });

  it('autorizza solo gli host di API e tile, e i worker blob: di MapLibre', () => {
    const csp = buildCsp(base);
    const connect = directive(csp, 'connect-src');
    expect(connect).toEqual(
      expect.arrayContaining([
        "'self'",
        'https://api.ecoqui.test',
        'https://tiles.example.org',
        'https://fonts.example.org',
        'https://sat.example.org',
      ]),
    );
    expect(connect).not.toContain('*');
    expect(directive(csp, 'worker-src')).toContain('blob:');
    expect(directive(csp, 'img-src')).toEqual(
      expect.arrayContaining(['blob:', 'data:', 'https://sat.example.org']),
    );
  });

  it('in sviluppo ammette unsafe-eval e websocket, in produzione forza https', () => {
    const dev = buildCsp({ ...base, isDev: true });
    expect(directive(dev, 'script-src')).toContain("'unsafe-eval'");
    expect(directive(dev, 'connect-src')).toContain('ws:');
    expect(dev).not.toContain('upgrade-insecure-requests');
    expect(buildCsp(base)).toContain('upgrade-insecure-requests');
  });

  it("aggiunge l'origine dei media se configurata, senza duplicati", () => {
    const csp = buildCsp({
      ...base,
      mediaUrl: 'https://media.ecoqui.test/bucket',
      apiUrl: 'https://api.ecoqui.test',
    });
    expect(directive(csp, 'img-src')).toContain('https://media.ecoqui.test');
    const connect = directive(csp, 'connect-src');
    expect(new Set(connect).size).toBe(connect.length);
  });

  it("con OIDC aggiunge l'origine dell'issuer a connect-src e form-action (solo l'origine)", () => {
    const csp = buildCsp({ ...base, oidcIssuer: 'https://auth.dimensione4.it/oauth/v2' });
    expect(directive(csp, 'connect-src')).toContain('https://auth.dimensione4.it');
    expect(directive(csp, 'form-action')).toEqual(["'self'", 'https://auth.dimensione4.it']);
    // Lo script e le immagini non si allargano.
    expect(directive(csp, 'script-src')).not.toContain('https://auth.dimensione4.it');
    expect(directive(csp, 'img-src')).not.toContain('https://auth.dimensione4.it');
  });

  it('senza OIDC (o con un issuer non valido) non cambia nulla', () => {
    const plain = buildCsp(base);
    expect(buildCsp({ ...base, oidcIssuer: undefined })).toBe(plain);
    expect(buildCsp({ ...base, oidcIssuer: 'non un url' })).toBe(plain);
  });
});

describe('buildCsp con le tile Esri', () => {
  const esri = `${ARCGIS_IMAGERY_URL}?token=k`;

  it("aggiunge l'host ArcGIS a img-src e connect-src solo se è la sorgente satellite", () => {
    const csp = buildCsp({ ...base, orthoTilesUrl: esri });
    expect(directive(csp, 'img-src')).toContain('https://ibasemaps-api.arcgis.com');
    expect(directive(csp, 'connect-src')).toContain('https://ibasemaps-api.arcgis.com');
    const plain = buildCsp(base);
    expect(plain).not.toContain('arcgis.com');
  });

  it('non mette il token nella CSP', () => {
    expect(buildCsp({ ...base, orthoTilesUrl: esri })).not.toContain('token=');
  });
});

describe('originOf', () => {
  it("estrae l'origine anche dai template con segnaposto", () => {
    expect(originOf('https://a.example.org:8443/x/{z}/{x}/{y}.png')).toBe(
      'https://a.example.org:8443',
    );
  });

  it('scarta valori non validi o con schemi strani', () => {
    expect(originOf(undefined)).toBeUndefined();
    expect(originOf('non un url')).toBeUndefined();
    expect(originOf('javascript:alert(1)')).toBeUndefined();
  });
});

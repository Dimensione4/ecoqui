import { describe, expect, it } from 'vitest';
import { apiOrigin, isApiRequest } from './api-request';

const req = (headers: Record<string, string> = {}) => ({ headers: new Headers(headers) });
const ORIGIN = 'https://api.ecoqui.example';

describe('service worker: richieste che non vanno in cache', () => {
  it('ricava l\'origine dall\'URL dell\'API', () => {
    expect(apiOrigin('https://api.ecoqui.example/v1/')).toBe(ORIGIN);
    expect(apiOrigin('')).toBeNull();
    expect(apiOrigin(undefined)).toBeNull();
    expect(apiOrigin('non un url')).toBeNull();
  });

  it("riconosce l'origine dell'API", () => {
    expect(isApiRequest(req(), new URL(`${ORIGIN}/v1/reports/nearby?lat=1`), ORIGIN)).toBe(true);
  });

  it('riconosce qualsiasi richiesta con Authorization, anche su un altro host', () => {
    expect(
      isApiRequest(req({ Authorization: 'Bearer x' }), new URL('https://altro.example/a'), null),
    ).toBe(true);
  });

  it('riconosce i percorsi /v1/ anche se la variabile non è inlinata', () => {
    expect(isApiRequest(req(), new URL('https://app.example/v1/photos/a.webp'), null)).toBe(true);
  });

  it('non mette mai in cache la callback del login (codice nell\'URL)', () => {
    for (const path of ['/auth/callback?code=abc&state=x', '/en/auth/callback?code=abc']) {
      expect(isApiRequest(req(), new URL(`https://app.example${path}`), ORIGIN)).toBe(true);
    }
  });

  it('lascia passare tile e pagine alla cache normale', () => {
    expect(isApiRequest(req(), new URL('https://tiles.maps.eox.at/z/1/2/3.jpg'), ORIGIN)).toBe(
      false,
    );
    expect(isApiRequest(req(), new URL('https://app.example/it'), ORIGIN)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { DEFAULT_RETURN_TO, isSafeReturnTo, sanitizeReturnTo } from './return-to';

describe('returnTo', () => {
  it('accetta percorsi interni, anche con query e hash', () => {
    for (const value of ['/', '/segnala', '/segnalazioni/abc-123', '/profilo?tab=1#x', '/en/segnala']) {
      expect(isSafeReturnTo(value), value).toBe(true);
    }
  });

  it('rifiuta URL esterni e protocol-relative', () => {
    for (const value of [
      'https://evil.example',
      'http://evil.example/x',
      '//evil.example',
      '//evil.example/x',
      'javascript:alert(1)',
      'data:text/html,x',
      'evil.example',
      'segnala',
    ]) {
      expect(isSafeReturnTo(value), value).toBe(false);
    }
  });

  it('rifiuta i trucchi con backslash, caratteri di controllo e spazi', () => {
    for (const value of ['/\\evil.example', '/\\/evil.example', '/\t/evil.example', '/\n/x', ' /x', '/%00']) {
      // `/%00` è solo percent-encoding di un percorso: resta valido; gli altri no.
      expect(isSafeReturnTo(value), JSON.stringify(value)).toBe(value === '/%00');
    }
  });

  it('rifiuta valori non stringa, vuoti o troppo lunghi', () => {
    for (const value of [undefined, null, 42, {}, ['/x'], '', `/${'a'.repeat(600)}`]) {
      expect(isSafeReturnTo(value)).toBe(false);
    }
  });

  it('rifiuta le pagine del flusso di login, per non fare cicli', () => {
    for (const value of ['/auth/callback', '/auth/callback?code=1', '/accedi', '/en/accedi']) {
      expect(isSafeReturnTo(value), value).toBe(false);
    }
  });

  it('sanitizeReturnTo restituisce il valore sicuro o il fallback', () => {
    expect(sanitizeReturnTo('/segnala')).toBe('/segnala');
    expect(sanitizeReturnTo('//evil.example')).toBe(DEFAULT_RETURN_TO);
    expect(sanitizeReturnTo('https://evil.example', '/profilo')).toBe('/profilo');
    expect(sanitizeReturnTo(undefined)).toBe('/');
  });
});

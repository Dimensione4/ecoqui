import { describe, expect, it } from 'vitest';
import {
  buildScope,
  projectAudienceScope,
  resolveOidcConfig,
  type OidcEnv,
} from './oidc-config';

const ENV: OidcEnv = {
  issuer: 'https://auth.dimensione4.it',
  clientId: '312345@ecoqui',
  scope: undefined,
  audience: undefined,
  projectId: undefined,
};
const SITE = 'https://ecoqui.dimensione4.it';

describe('scope OIDC', () => {
  it('di default: openid profile email offline_access', () => {
    expect(buildScope(undefined, undefined)).toBe('openid profile email offline_access urn:zitadel:iam:org:project:roles');
    expect(buildScope('  ', '')).toBe('openid profile email offline_access urn:zitadel:iam:org:project:roles');
  });

  it("con l'ID progetto aggiunge lo scope di audience di Zitadel", () => {
    expect(buildScope(undefined, '987654')).toBe(
      'openid profile email offline_access urn:zitadel:iam:org:project:roles urn:zitadel:iam:org:project:id:987654:aud',
    );
    expect(projectAudienceScope('1')).toBe('urn:zitadel:iam:org:project:id:1:aud');
  });

  it('uno scope personalizzato sostituisce i default, senza duplicati', () => {
    expect(buildScope('openid email', undefined)).toBe('openid email');
    expect(buildScope('openid openid email', '7')).toBe(
      'openid email urn:zitadel:iam:org:project:id:7:aud',
    );
    expect(buildScope('openid urn:zitadel:iam:org:project:id:7:aud', '7')).toBe(
      'openid urn:zitadel:iam:org:project:id:7:aud',
    );
  });
});

describe('configurazione OIDC', () => {
  it('senza issuer o client id è null (login non configurato)', () => {
    expect(resolveOidcConfig({ ...ENV, issuer: undefined }, SITE)).toBeNull();
    expect(resolveOidcConfig({ ...ENV, clientId: undefined }, SITE)).toBeNull();
    expect(resolveOidcConfig({ ...ENV, clientId: '  ' }, SITE)).toBeNull();
  });

  it("rifiuta un issuer non valido o non https (tranne localhost)", () => {
    expect(resolveOidcConfig({ ...ENV, issuer: 'auth.dimensione4.it' }, SITE)).toBeNull();
    expect(resolveOidcConfig({ ...ENV, issuer: 'http://auth.dimensione4.it' }, SITE)).toBeNull();
    expect(resolveOidcConfig({ ...ENV, issuer: 'javascript:alert(1)' }, SITE)).toBeNull();
    expect(resolveOidcConfig({ ...ENV, issuer: 'http://localhost:8080' }, SITE)?.authority).toBe(
      'http://localhost:8080',
    );
  });

  it('costruisce authority, redirect URI e post-logout URI', () => {
    const config = resolveOidcConfig({ ...ENV, issuer: 'https://auth.dimensione4.it/' }, `${SITE}/`);
    expect(config).toEqual({
      authority: 'https://auth.dimensione4.it',
      clientId: '312345@ecoqui',
      scope: 'openid profile email offline_access urn:zitadel:iam:org:project:roles',
      audience: undefined,
      redirectUri: 'https://ecoqui.dimensione4.it/auth/callback',
      postLogoutRedirectUri: 'https://ecoqui.dimensione4.it/',
    });
  });

  it('porta con sé audience e scope di progetto se impostati', () => {
    const config = resolveOidcConfig({ ...ENV, audience: 'ecoqui-api', projectId: '42' }, SITE);
    expect(config?.audience).toBe('ecoqui-api');
    expect(config?.scope).toContain('urn:zitadel:iam:org:project:id:42:aud');
  });
});

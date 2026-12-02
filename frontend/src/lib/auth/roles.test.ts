import { describe, expect, it } from 'vitest';
import {
  ROLES_CLAIM,
  decodeJwtPayload,
  isAdmin,
  isMunicipality,
  municipalityAccess,
  readRoles,
  roleLevel,
} from './roles';

function jwt(payload: unknown): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'ES256' })}.${encode(payload)}.firma`;
}

describe('lettura dei ruoli dal token Zitadel', () => {
  it('legge i ruoli dal claim urn:zitadel:iam:org:project:roles (oggetto ruolo → org)', () => {
    const token = jwt({ [ROLES_CLAIM]: { 'municipality.operator': { '123': 'comune.example' } } });
    expect(readRoles(token)).toEqual(['municipality.operator']);
  });

  it("legge anche il claim del progetto specifico e unisce senza duplicati", () => {
    const token = jwt({
      [ROLES_CLAIM]: { 'municipality.viewer': { '1': 'a' } },
      'urn:zitadel:iam:org:project:987:roles': { 'municipality.viewer': { '1': 'a' }, admin: {} },
    });
    expect(readRoles(token)).toEqual(['admin', 'municipality.viewer']);
  });

  it('un token senza ruoli, opaco o malformato dà nessun ruolo', () => {
    expect(readRoles(jwt({ sub: 'u1' }))).toEqual([]);
    expect(readRoles('opaque-token-123')).toEqual([]);
    expect(readRoles('a.@@@.c')).toEqual([]);
    expect(readRoles(null)).toEqual([]);
    expect(readRoles(undefined)).toEqual([]);
  });

  it('decodifica i caratteri non ASCII del payload', () => {
    expect(decodeJwtPayload(jwt({ name: 'Perché è così' }))?.name).toBe('Perché è così');
  });

  it('ignora i claim con forma inattesa', () => {
    expect(readRoles(jwt({ [ROLES_CLAIM]: 'admin' }))).toEqual([]);
    expect(readRoles(jwt({ [ROLES_CLAIM]: { 'municipality.x': {} }, x: 1 }))).toEqual([
      'municipality.x',
    ]);
  });
});

describe('ruoli e accesso alle pagine', () => {
  it('municipality.* e admin vedono la dashboard del Comune, gli altri no', () => {
    expect(isMunicipality(['municipality.operator'])).toBe(true);
    expect(isMunicipality(['municipality'])).toBe(false);
    expect(isMunicipality(['admin'])).toBe(true);
    expect(isMunicipality(['volunteer'])).toBe(false);
    expect(isMunicipality([])).toBe(false);
    expect(isAdmin(['admin'])).toBe(true);
  });

  it('livello di ruolo: admin > comune > cittadino', () => {
    expect(roleLevel(['municipality.a', 'admin'])).toBe('admin');
    expect(roleLevel(['municipality.a'])).toBe('municipality');
    expect(roleLevel(['volunteer'])).toBe('citizen');
  });

  it('guardia di /comune: accedi → vietato → consentito', () => {
    expect(municipalityAccess(false, ['admin'])).toBe('signin');
    expect(municipalityAccess(true, [])).toBe('forbidden');
    expect(municipalityAccess(true, ['volunteer'])).toBe('forbidden');
    expect(municipalityAccess(true, ['municipality.operator'])).toBe('allowed');
  });
});

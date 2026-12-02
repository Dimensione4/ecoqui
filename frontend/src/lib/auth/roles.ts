/**
 * Ruoli dell'utente, letti dall'access token (JWT) di Zitadel.
 *
 * Zitadel mette i ruoli del progetto nel claim `urn:zitadel:iam:org:project:roles`, un oggetto
 * `{ "<ruolo>": { "<orgId>": "<dominio>" } }` (con l'audience del progetto anche
 * `urn:zitadel:iam:org:project:<projectId>:roles`).
 *
 * ATTENZIONE: serve solo per l'interfaccia (mostrare o nascondere pagine e pulsanti). Il token
 * qui NON viene verificato: la protezione vera è nel backend, che controlla firma e ruoli.
 */
export const ROLES_CLAIM = 'urn:zitadel:iam:org:project:roles';
const PROJECT_ROLES_CLAIM = /^urn:zitadel:iam:org:project:[^:]+:roles$/;

export const ADMIN_ROLE = 'admin';
export const MUNICIPALITY_PREFIX = 'municipality.';

function decodeBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Payload di un JWT (senza verificarlo), o null se il token non è un JWT leggibile. */
export function decodeJwtPayload(token: string | null | undefined): Record<string, unknown> | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload: unknown = JSON.parse(decodeBase64Url(parts[1]));
    return payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function roleKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((role): role is string => typeof role === 'string');
  if (value && typeof value === 'object') return Object.keys(value);
  return [];
}

/** Ruoli presenti nel token (senza duplicati). Token illeggibile = nessun ruolo. */
export function readRoles(accessToken: string | null | undefined): string[] {
  const payload = decodeJwtPayload(accessToken);
  if (!payload) return [];
  const roles = new Set<string>(roleKeys(payload[ROLES_CLAIM]));
  for (const [claim, value] of Object.entries(payload)) {
    if (PROJECT_ROLES_CLAIM.test(claim)) roleKeys(value).forEach((role) => roles.add(role));
  }
  return [...roles].sort();
}

export function isAdmin(roles: readonly string[]): boolean {
  return roles.includes(ADMIN_ROLE);
}

/** Ruolo `municipality.*` (Comune) o `admin`: vede la dashboard del Comune. */
export function isMunicipality(roles: readonly string[]): boolean {
  return isAdmin(roles) || roles.some((role) => role.startsWith(MUNICIPALITY_PREFIX));
}

export type RoleLevel = 'admin' | 'municipality' | 'citizen';

export function roleLevel(roles: readonly string[]): RoleLevel {
  if (isAdmin(roles)) return 'admin';
  if (isMunicipality(roles)) return 'municipality';
  return 'citizen';
}

/** Guardia di pagina (solo UX): chi può vedere `/comune`. */
export type PageAccess = 'allowed' | 'signin' | 'forbidden';

export function municipalityAccess(signedIn: boolean, roles: readonly string[]): PageAccess {
  if (!signedIn) return 'signin';
  return isMunicipality(roles) ? 'allowed' : 'forbidden';
}

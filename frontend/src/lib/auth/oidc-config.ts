/**
 * Configurazione OIDC per Zitadel (Authorization Code + PKCE, client pubblico).
 * Funzioni pure: leggono solo i parametri, così si testano senza browser né librerie.
 */

/** Scope che chiede a Zitadel i ruoli del progetto nei token (claim urn:zitadel:iam:org:project:roles). */
export const ROLES_SCOPE = 'urn:zitadel:iam:org:project:roles';

export const DEFAULT_SCOPES = ['openid', 'profile', 'email', 'offline_access', ROLES_SCOPE] as const;

export interface OidcEnv {
  issuer: string | undefined;
  clientId: string | undefined;
  /** Sostituisce gli scope di default (separati da spazio). */
  scope: string | undefined;
  /** Parametro `audience` aggiuntivo nella richiesta di autorizzazione (facoltativo). */
  audience: string | undefined;
  /** ID progetto Zitadel: aggiunge lo scope che mette il progetto come audience del token. */
  projectId: string | undefined;
}

export interface OidcConfig {
  authority: string;
  clientId: string;
  scope: string;
  audience: string | undefined;
  redirectUri: string;
  postLogoutRedirectUri: string;
}

/** Scope che in Zitadel aggiunge il progetto all'audience dell'access token. */
export function projectAudienceScope(projectId: string): string {
  return `urn:zitadel:iam:org:project:id:${projectId}:aud`;
}

/** Scope finale: quelli indicati (o i default) più, se c'è il progetto, il suo scope di audience. */
export function buildScope(scope: string | undefined, projectId: string | undefined): string {
  const base = scope?.trim() ? scope.trim().split(/\s+/) : [...DEFAULT_SCOPES];
  const project = projectId?.trim();
  if (project) {
    const audienceScope = projectAudienceScope(project);
    if (!base.includes(audienceScope)) base.push(audienceScope);
  }
  return [...new Set(base)].join(' ');
}

/** L'issuer deve essere https (http solo su localhost, per lo sviluppo). */
function validIssuer(raw: string): string | null {
  try {
    const url = new URL(raw);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return null;
    return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/**
 * Configurazione completa, o `null` se mancano issuer o client id (o l'issuer non è valido):
 * in quel caso l'accesso risulta "non ancora configurato" e l'app non va in errore.
 */
export function resolveOidcConfig(env: OidcEnv, siteUrl: string): OidcConfig | null {
  const issuer = env.issuer?.trim();
  const clientId = env.clientId?.trim();
  if (!issuer || !clientId) return null;
  const authority = validIssuer(issuer);
  if (!authority) return null;
  const site = siteUrl.replace(/\/+$/, '');
  return {
    authority,
    clientId,
    scope: buildScope(env.scope, env.projectId),
    audience: env.audience?.trim() || undefined,
    redirectUri: `${site}/auth/callback`,
    postLogoutRedirectUri: `${site}/`,
  };
}

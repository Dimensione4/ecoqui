/**
 * Content Security Policy basata su nonce, costruita a ogni richiesta dal proxy (src/proxy.ts).
 * Funzione pura: facile da testare.
 *
 * Note di progetto:
 *  - script-src: nonce + 'strict-dynamic'. Con il nonce le pagine sono renderizzate a ogni richiesta.
 *  - style-src: 'unsafe-inline' perché React/Next e MapLibre usano attributi style="…" che il nonce non copre.
 *    Gli script restano il vero bersaglio della CSP.
 *  - OIDC: l'origine dell'issuer sta in connect-src (discovery, token endpoint, JWKS) e in form-action
 *    (i redirect dopo l'invio di un form verso il provider).
 *  - worker-src blob: serve a MapLibre (web worker); connect-src/img-src elencano solo gli host delle tile.
 */

export interface CspOptions {
  nonce: string;
  isDev: boolean;
  apiUrl: string;
  mediaUrl?: string | undefined;
  pmtilesUrl: string;
  glyphsUrl: string;
  orthoTilesUrl: string;
  /** Issuer OIDC (Zitadel): connect-src (discovery, token, JWKS) e form-action. */
  oidcIssuer?: string | undefined;
}

/** Estrae l'origine da un URL, anche se è un template con {z}/{x}/{y}. Ritorna undefined se non valido. */
export function originOf(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const { protocol, host } = new URL(url.replace(/\{[^}]*\}/g, 'x'));
    if (protocol !== 'https:' && protocol !== 'http:') return undefined;
    return `${protocol}//${host}`;
  } catch {
    return undefined;
  }
}

function unique(values: Array<string | undefined>): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))];
}

export function buildCsp(options: CspOptions): string {
  const api = originOf(options.apiUrl);
  const media = originOf(options.mediaUrl);
  const tileHosts = unique([
    originOf(options.pmtilesUrl),
    originOf(options.glyphsUrl),
    originOf(options.orthoTilesUrl),
  ]);

  const scriptSrc = ["'self'", `'nonce-${options.nonce}'`, "'strict-dynamic'"];
  if (options.isDev) scriptSrc.push("'unsafe-eval'"); // richiesto da React in sviluppo

  const oidc = originOf(options.oidcIssuer);

  const connectSrc = unique(["'self'", api, media, oidc, ...tileHosts]);
  if (options.isDev) connectSrc.push('ws:', 'wss:');

  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    ['script-src', scriptSrc],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', unique(["'self'", 'blob:', 'data:', api, media, ...tileHosts])],
    ['font-src', ["'self'"]],
    ['connect-src', connectSrc],
    ['worker-src', ["'self'", 'blob:']],
    ['child-src', ['blob:']],
    ['manifest-src', ["'self'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', unique(["'self'", oidc])],
    ['frame-ancestors', ["'none'"]],
  ];
  if (!options.isDev) directives.push(['upgrade-insecure-requests', []]);

  return directives.map(([name, values]) => [name, ...values].join(' ')).join('; ');
}

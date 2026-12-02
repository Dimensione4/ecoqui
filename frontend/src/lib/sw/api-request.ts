/** Origine (schema + host + porta) di un URL, o null se manca o non è valido. */
export function apiOrigin(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Vero per le richieste che non vanno mai in cache: origine dell'API (NEXT_PUBLIC_API_URL),
 * qualsiasi percorso `/v1/*`, qualsiasi richiesta con header `Authorization` e la pagina di
 * callback del login (`/auth/callback`, con il codice di autorizzazione nell'URL).
 * Se la variabile non fosse inlinata nel worker restano comunque le altre due condizioni.
 */
export function isApiRequest(
  request: { headers: Pick<Headers, 'has'> },
  url: URL,
  origin: string | null,
): boolean {
  return (
    request.headers.has('Authorization') ||
    (origin !== null && url.origin === origin) ||
    url.pathname.startsWith('/v1/') ||
    /^(?:\/en)?\/auth\//.test(url.pathname)
  );
}

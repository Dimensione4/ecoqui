/**
 * Validazione di `returnTo`, il percorso a cui tornare dopo il login.
 * Evita l'open redirect: accetta solo percorsi interni (iniziano con `/`, non con `//` né `/\`),
 * senza schemi, caratteri di controllo o backslash. Tutto il resto vale come "nessun returnTo".
 */
export const DEFAULT_RETURN_TO = '/';

const MAX_LENGTH = 512;
/** Pagine del flusso di login: tornarci creerebbe un ciclo. */
const LOOP_PATHS = ['/auth/callback', '/accedi'];

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function isSafeReturnTo(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > MAX_LENGTH) return false;
  if (!value.startsWith('/') || value.startsWith('//')) return false;
  // Backslash (i browser li trattano come "/"), caratteri di controllo e spazi iniziali.
  if (value.includes('\\') || hasControlChars(value)) return false;
  // Un percorso interno non ha schema: "/\t/evil.com" o "/%2F/" li blocca la riga sopra e la prova sotto.
  let url: URL;
  try {
    url = new URL(value, 'http://internal.invalid');
  } catch {
    return false;
  }
  if (url.origin !== 'http://internal.invalid') return false;
  const path = url.pathname.replace(/^\/en(?=\/|$)/, '') || '/';
  return !LOOP_PATHS.some((loop) => path === loop || path.startsWith(`${loop}/`));
}

/** Il valore se è un percorso interno sicuro, altrimenti `fallback`. */
export function sanitizeReturnTo(value: unknown, fallback: string = DEFAULT_RETURN_TO): string {
  return isSafeReturnTo(value) ? value : fallback;
}

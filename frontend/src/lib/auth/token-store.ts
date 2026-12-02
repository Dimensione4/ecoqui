/**
 * Store in memoria del token di accesso.
 *
 * Il token vive solo in questa variabile di modulo: niente localStorage/sessionStorage/cookie
 * leggibili da JS, così uno XSS non può rubarlo da lì e un ricaricamento della pagina lo azzera
 * (il provider di identità lo riemette in modo silenzioso, vedi `AuthProvider`).
 */
export interface TokenStore {
  get(): string | null;
  set(token: string | null): void;
  clear(): void;
  /** Chiama `listener` a ogni cambio; restituisce la funzione per smettere di ascoltare. */
  subscribe(listener: () => void): () => void;
}

export function createTokenStore(): TokenStore {
  let token: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    get: () => token,
    set(next) {
      const value = next && next.trim() ? next : null;
      if (value === token) return;
      token = value;
      emit();
    },
    clear() {
      this.set(null);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Istanza condivisa dal client API del browser. */
export const tokenStore = createTokenStore();

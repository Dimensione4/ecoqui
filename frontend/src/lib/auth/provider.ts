/**
 * Contratto con il provider di identità (oggi Zitadel via OIDC, vedi oidc-provider.ts).
 *
 * Il backend accetta un JWT firmato in `Authorization: Bearer`. Il provider, dopo il login
 * (Authorization Code + PKCE), mette l'access token in `tokenStore` (solo memoria, mai
 * localStorage); il client API lo legge da lì.
 */
export interface AuthUser {
  name: string | null;
  email: string | null;
  /** Ruoli letti dall'access token (solo per l'interfaccia: i permessi veri li controlla il backend). */
  roles: string[];
}

export interface AuthProvider {
  /** Avvia l'accesso: redirect al provider. `returnTo` è un percorso interno (validato). */
  signIn(options?: { returnTo?: string }): Promise<void>;
  /**
   * Completa il login sulla pagina di callback (scambio del codice) e dice dove tornare.
   * Chiamarla più volte con lo stesso URL (React Strict Mode) dà lo stesso risultato.
   */
  completeSignIn(): Promise<{ returnTo: string }>;
  /** Chiude la sessione (svuota subito il token in memoria) e porta al logout del provider. */
  signOut(): Promise<void>;
  /** Token valido o null se non c'è una sessione. */
  getAccessToken(): Promise<string | null>;
  /** Utente della sessione corrente (da id_token), o null. Riferimento stabile tra due cambi. */
  getUser(): AuthUser | null;
  /** Avvisa a ogni cambio di sessione; restituisce la funzione per smettere di ascoltare. */
  subscribe(listener: () => void): () => void;
}

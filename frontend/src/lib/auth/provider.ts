/**
 * Contratto con il provider di identità.
 *
 * TODO(auth): il provider vero (OIDC: Keycloak, Authentik, Zitadel, un IdP del Comune…) lo sceglie
 * il progetto. Il backend accetta un JWT firmato (EdDSA o ES256) in `Authorization: Bearer`.
 * Quando il provider è scelto basta un'implementazione di `AuthProvider` che, dopo il login
 * (Authorization Code + PKCE), chiama `tokenStore.set(accessToken)`; il client API lo legge da lì.
 * Il token resta in memoria (vedi token-store.ts): per la sessione lunga usare il refresh
 * silenzioso o un cookie httpOnly gestito dal provider, mai localStorage.
 */
export interface AuthProvider {
  /** Avvia l'accesso (di solito un redirect al provider). `returnTo` è un percorso interno. */
  signIn(options?: { returnTo?: string }): Promise<void>;
  /** Registra un nuovo account, se il provider lo permette. */
  signUp?(options?: { returnTo?: string }): Promise<void>;
  /** Chiude la sessione e svuota il token in memoria. */
  signOut(): Promise<void>;
  /**
   * Restituisce un token valido (rinnovandolo se serve) o null se non c'è una sessione.
   * È il `getAccessToken` da passare al client API.
   */
  getAccessToken(): Promise<string | null>;
}

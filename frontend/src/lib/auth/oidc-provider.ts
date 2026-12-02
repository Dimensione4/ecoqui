import type { AuthProvider, AuthUser } from './provider';
import { readRoles } from './roles';
import { sanitizeReturnTo } from './return-to';
import type { OidcConfig } from './oidc-config';
import type { TokenStore } from './token-store';

/**
 * Parte minima di oidc-client-ts che usiamo: così il provider si testa con un finto UserManager
 * e la libreria (pesante) si carica solo quando serve.
 */
export interface OidcUser {
  access_token: string;
  expired?: boolean | undefined;
  state?: unknown;
  profile: { name?: string | undefined; email?: string | undefined };
}

export interface OidcUserManager {
  signinRedirect(args?: {
    state?: unknown;
    extraQueryParams?: Record<string, string>;
  }): Promise<void>;
  signinRedirectCallback(url?: string): Promise<OidcUser>;
  signoutRedirect(args?: { post_logout_redirect_uri?: string }): Promise<void>;
  removeUser(): Promise<void>;
  getUser(): Promise<OidcUser | null>;
  events: {
    addUserLoaded(callback: (user: OidcUser) => void): void;
    addUserUnloaded(callback: () => void): void;
    addAccessTokenExpired(callback: () => void): void;
    addSilentRenewError(callback: (error: Error) => void): void;
  };
}

export interface OidcProviderDeps {
  config: OidcConfig;
  store: TokenStore;
  /** Crea il UserManager (importa oidc-client-ts). Chiamata una sola volta, solo nel browser. */
  createUserManager: (config: OidcConfig) => Promise<OidcUserManager>;
  /** URL corrente (con `?code=…&state=…`) per la callback. Default: window.location.href. */
  currentUrl?: () => string;
}

function toAuthUser(user: OidcUser): AuthUser {
  return {
    name: user.profile.name?.trim() || null,
    email: user.profile.email?.trim() || null,
    roles: readRoles(user.access_token),
  };
}

/** `returnTo` salvato nello `state` del login: lo rivalidiamo anche al ritorno. */
function returnToFromState(state: unknown): string {
  if (state && typeof state === 'object' && 'returnTo' in state) {
    return sanitizeReturnTo((state as { returnTo: unknown }).returnTo);
  }
  return sanitizeReturnTo(undefined);
}

export function createOidcAuthProvider(deps: OidcProviderDeps): AuthProvider {
  const { config, store } = deps;
  let managerPromise: Promise<OidcUserManager> | null = null;
  let user: AuthUser | null = null;
  let callbackPromise: { url: string; promise: Promise<{ returnTo: string }> } | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  function applyUser(next: OidcUser | null) {
    if (next && !next.expired) {
      store.set(next.access_token);
      user = toAuthUser(next);
    } else {
      store.clear();
      user = null;
    }
    emit();
  }

  function manager(): Promise<OidcUserManager> {
    managerPromise ??= deps.createUserManager(config).then((created) => {
      // Rinnovo silenzioso (refresh token): ogni nuovo utente carica il token fresco in memoria.
      created.events.addUserLoaded(applyUser);
      created.events.addUserUnloaded(() => applyUser(null));
      created.events.addAccessTokenExpired(() => applyUser(null));
      // Se il rinnovo fallisce la sessione non è più valida: si torna a "non connesso".
      created.events.addSilentRenewError(() => applyUser(null));
      return created;
    });
    return managerPromise;
  }

  return {
    async signIn({ returnTo } = {}) {
      const client = await manager();
      await client.signinRedirect({
        state: { returnTo: sanitizeReturnTo(returnTo) },
        ...(config.audience ? { extraQueryParams: { audience: config.audience } } : {}),
      });
    },

    completeSignIn() {
      const url = (deps.currentUrl ?? (() => window.location.href))();
      // Il codice di autorizzazione vale una volta sola: il doppio effetto di Strict Mode
      // deve riusare la stessa richiesta, non farne una seconda (che fallirebbe).
      if (callbackPromise?.url === url) return callbackPromise.promise;
      const promise = manager().then(async (client) => {
        const signedIn = await client.signinRedirectCallback(url);
        applyUser(signedIn);
        return { returnTo: returnToFromState(signedIn.state) };
      });
      callbackPromise = { url, promise };
      return promise;
    },

    async signOut() {
      // Prima il token in memoria, poi il redirect: anche se il logout remoto fallisce,
      // da qui in avanti il client non manda più il Bearer.
      applyUser(null);
      const client = await manager();
      await client.signoutRedirect({ post_logout_redirect_uri: config.postLogoutRedirectUri });
    },

    async getAccessToken() {
      return store.get();
    },

    getUser: () => user,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Crea il vero UserManager di oidc-client-ts. Import dinamico: la libreria non pesa sulle altre pagine. */
export async function createOidcClientUserManager(config: OidcConfig): Promise<OidcUserManager> {
  const { UserManager, WebStorageStateStore, InMemoryWebStorage } = await import('oidc-client-ts');
  const manager = new UserManager({
    authority: config.authority,
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    post_logout_redirect_uri: config.postLogoutRedirectUri,
    response_type: 'code', // Authorization Code + PKCE (S256), client pubblico senza secret
    scope: config.scope,
    // Utente e token solo in memoria: un ricaricamento li azzera (un XSS non trova nulla in
    // localStorage). Lo `state` del login (verifier PKCE, returnTo) resta nello store di default
    // (sessionStorage): serve per sopravvivere al redirect e non contiene token.
    userStore: new WebStorageStateStore({ store: new InMemoryWebStorage() }),
    automaticSilentRenew: true, // rinnovo con il refresh token (scope offline_access)
  });
  return manager as unknown as OidcUserManager;
}

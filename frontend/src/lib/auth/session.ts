import { publicConfig } from '@/lib/config';
import { createOidcAuthProvider, createOidcClientUserManager } from './oidc-provider';
import type { AuthProvider } from './provider';
import { tokenStore } from './token-store';

let provider: AuthProvider | null | undefined;

/** true se le variabili OIDC ci sono: altrimenti il login è disattivato (niente crash). */
export const isAuthConfigured = publicConfig.oidc !== null;

/**
 * Provider condiviso nel browser (uno solo, così il rinnovo silenzioso continua tra le pagine).
 * Costruirlo non carica oidc-client-ts: la libreria arriva al primo signIn/callback/logout.
 */
export function getAuthProvider(): AuthProvider | null {
  if (provider !== undefined) return provider;
  const config = publicConfig.oidc;
  provider = config
    ? createOidcAuthProvider({
        config,
        store: tokenStore,
        createUserManager: createOidcClientUserManager,
      })
    : null;
  return provider;
}

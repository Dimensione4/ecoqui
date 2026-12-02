import { describe, expect, it, vi } from 'vitest';
import { resolveOidcConfig } from './oidc-config';
import {
  createOidcAuthProvider,
  type OidcUser,
  type OidcUserManager,
} from './oidc-provider';
import { createTokenStore } from './token-store';

const CONFIG = resolveOidcConfig(
  { issuer: 'https://auth.example.it', clientId: 'cid', scope: undefined, audience: 'api', projectId: undefined },
  'https://app.example.it',
);
if (!CONFIG) throw new Error('configurazione di test non valida');

const USER: OidcUser = {
  access_token: 'jwt-1',
  expired: false,
  state: { returnTo: '/segnala' },
  profile: { name: 'Ada Lovelace', email: 'ada@example.it' },
};

function fakeManager() {
  const handlers: { loaded?: (u: OidcUser) => void; unloaded?: () => void; expired?: () => void } = {};
  const manager = {
    signinRedirect: vi.fn(async () => {}),
    signinRedirectCallback: vi.fn(async () => USER),
    signoutRedirect: vi.fn(async () => {}),
    removeUser: vi.fn(async () => {}),
    getUser: vi.fn(async () => null),
    events: {
      addUserLoaded: (cb: (u: OidcUser) => void) => void (handlers.loaded = cb),
      addUserUnloaded: (cb: () => void) => void (handlers.unloaded = cb),
      addAccessTokenExpired: (cb: () => void) => void (handlers.expired = cb),
      addSilentRenewError: () => {},
    },
  };
  return { manager, handlers };
}

function setup(url = 'https://app.example.it/auth/callback?code=abc&state=xyz') {
  const { manager, handlers } = fakeManager();
  const store = createTokenStore();
  const createUserManager = vi.fn(async () => manager as unknown as OidcUserManager);
  const provider = createOidcAuthProvider({
    config: CONFIG!,
    store,
    createUserManager,
    currentUrl: () => url,
  });
  return { provider, manager, handlers, store, createUserManager };
}

describe('provider OIDC (Zitadel)', () => {
  it('signIn fa il redirect con il returnTo nello state e senza caricare nulla prima', async () => {
    const { provider, manager, createUserManager } = setup();
    expect(createUserManager).not.toHaveBeenCalled();
    await provider.signIn({ returnTo: '/profilo' });
    expect(manager.signinRedirect).toHaveBeenCalledWith({
      state: { returnTo: '/profilo' },
      extraQueryParams: { audience: 'api' },
    });
  });

  it('signIn ignora un returnTo esterno', async () => {
    const { provider, manager } = setup();
    await provider.signIn({ returnTo: 'https://evil.example' });
    expect(manager.signinRedirect).toHaveBeenCalledWith(
      expect.objectContaining({ state: { returnTo: '/' } }),
    );
  });

  it("completeSignIn mette il token SOLO nello store in memoria e ridà il returnTo", async () => {
    const { provider, store } = setup();
    const result = await provider.completeSignIn();
    expect(result).toEqual({ returnTo: '/segnala' });
    expect(store.get()).toBe('jwt-1');
    expect(await provider.getAccessToken()).toBe('jwt-1');
    expect(provider.getUser()).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@example.it',
      roles: [],
    });
    expect(JSON.stringify({ ...globalThis.localStorage })).not.toContain('jwt-1');
  });

  it('un returnTo manomesso nello state diventa "/"', async () => {
    const { provider, manager } = setup();
    manager.signinRedirectCallback.mockResolvedValueOnce({ ...USER, state: { returnTo: '//evil.example' } });
    expect((await provider.completeSignIn()).returnTo).toBe('/');
  });

  it('completeSignIn con lo stesso URL scambia il codice una volta sola (Strict Mode)', async () => {
    const { provider, manager } = setup();
    const [a, b] = await Promise.all([provider.completeSignIn(), provider.completeSignIn()]);
    expect(a).toEqual(b);
    expect(manager.signinRedirectCallback).toHaveBeenCalledTimes(1);
  });

  it('un login non riuscito lascia la sessione vuota e propaga l\'errore', async () => {
    const { provider, manager, store } = setup();
    manager.signinRedirectCallback.mockRejectedValueOnce(new Error('invalid_grant'));
    await expect(provider.completeSignIn()).rejects.toThrow('invalid_grant');
    expect(store.get()).toBeNull();
    expect(provider.getUser()).toBeNull();
  });

  it('il rinnovo silenzioso aggiorna il token in memoria; la scadenza lo svuota', async () => {
    const { provider, handlers, store } = setup();
    await provider.completeSignIn();
    handlers.loaded?.({ ...USER, access_token: 'jwt-2' });
    expect(store.get()).toBe('jwt-2');
    handlers.expired?.();
    expect(store.get()).toBeNull();
    expect(provider.getUser()).toBeNull();
  });

  it('avvisa chi ascolta a ogni cambio di sessione', async () => {
    const { provider } = setup();
    const listener = vi.fn();
    const stop = provider.subscribe(listener);
    await provider.completeSignIn();
    expect(listener).toHaveBeenCalled();
    stop();
    const calls = listener.mock.calls.length;
    await provider.signOut();
    expect(listener.mock.calls.length).toBe(calls);
  });

  it('signOut svuota il token prima del redirect di logout', async () => {
    const { provider, manager, store } = setup();
    await provider.completeSignIn();
    manager.signoutRedirect.mockImplementationOnce(async () => {
      expect(store.get()).toBeNull();
    });
    await provider.signOut();
    expect(manager.signoutRedirect).toHaveBeenCalledWith({
      post_logout_redirect_uri: 'https://app.example.it/',
    });
    expect(provider.getUser()).toBeNull();
  });
});

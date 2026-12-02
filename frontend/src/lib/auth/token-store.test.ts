import { describe, expect, it, vi } from 'vitest';
import { createTokenStore } from './token-store';

describe('token store in memoria', () => {
  it('parte vuoto, conserva il token e lo svuota', () => {
    const store = createTokenStore();
    expect(store.get()).toBeNull();
    store.set('abc');
    expect(store.get()).toBe('abc');
    store.clear();
    expect(store.get()).toBeNull();
  });

  it('tratta una stringa vuota come nessun token', () => {
    const store = createTokenStore();
    store.set('   ');
    expect(store.get()).toBeNull();
  });

  it('avvisa chi ascolta solo quando il valore cambia e permette di smettere', () => {
    const store = createTokenStore();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.set('a');
    store.set('a');
    store.set('b');
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    store.set('c');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('non scrive su localStorage né sessionStorage', () => {
    const store = createTokenStore();
    store.set('segreto');
    expect(JSON.stringify(globalThis.localStorage ?? {})).not.toContain('segreto');
    expect(JSON.stringify(globalThis.sessionStorage ?? {})).not.toContain('segreto');
  });
});

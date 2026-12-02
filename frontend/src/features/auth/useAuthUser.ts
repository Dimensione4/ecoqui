'use client';

import { useSyncExternalStore } from 'react';
import { getAuthProvider } from '@/lib/auth/session';
import type { AuthUser } from '@/lib/auth/provider';

const noop = () => {};

function subscribe(listener: () => void) {
  return getAuthProvider()?.subscribe(listener) ?? noop;
}

/** Utente della sessione corrente (null sul server, senza sessione o con login non configurato). */
export function useAuthUser(): AuthUser | null {
  return useSyncExternalStore(
    subscribe,
    () => getAuthProvider()?.getUser() ?? null,
    () => null,
  );
}

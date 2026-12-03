'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type { MunicipalityRef } from '@/lib/api';
import {
  MUNICIPALITY_STORAGE_KEY,
  clearMunicipality,
  parseStoredMunicipality,
  saveMunicipality,
} from './municipality-storage';

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener); // altre schede
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function getSnapshot(): string | null {
  try {
    return window.localStorage.getItem(MUNICIPALITY_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Comune ricordato su questo dispositivo. Sul server (e al primo rendering di idratazione) vale null,
 * poi si allinea a localStorage senza differenze tra HTML del server e del client.
 */
export function useStoredMunicipality(): MunicipalityRef | null {
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return useMemo(() => parseStoredMunicipality(raw), [raw]);
}

export function rememberMunicipality(municipality: MunicipalityRef): void {
  saveMunicipality(municipality);
  notify();
}

export function forgetMunicipality(): void {
  clearMunicipality();
  notify();
}

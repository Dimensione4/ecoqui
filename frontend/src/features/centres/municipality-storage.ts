import { z } from 'zod';
import type { MunicipalityRef } from '@/lib/api';

/** Comune scelto dall'utente, ricordato su questo dispositivo (solo codice e nome, nessuna posizione). */
export const MUNICIPALITY_STORAGE_KEY = 'ecoqui.municipality';

const storedSchema = z.object({
  code: z.string().min(1).max(32),
  name: z.string().min(1).max(120),
});

/** Interpreta il valore salvato; qualunque cosa non valida vale "nessun Comune". */
export function parseStoredMunicipality(raw: string | null): MunicipalityRef | null {
  if (!raw) return null;
  try {
    const parsed = storedSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // accesso negato (modalità privata, cookie bloccati)
  }
}

export function loadMunicipality(storage: StorageLike | null = defaultStorage()): MunicipalityRef | null {
  if (!storage) return null;
  try {
    return parseStoredMunicipality(storage.getItem(MUNICIPALITY_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveMunicipality(
  municipality: MunicipalityRef,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      MUNICIPALITY_STORAGE_KEY,
      JSON.stringify({ code: municipality.code, name: municipality.name }),
    );
  } catch {
    // quota piena o storage non disponibile: il Comune non viene ricordato, nient'altro.
  }
}

export function clearMunicipality(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(MUNICIPALITY_STORAGE_KEY);
  } catch {
    // niente da fare
  }
}

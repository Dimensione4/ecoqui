import type { Point } from '@/lib/api/schemas';

/** Si smette di cercare quando la precisione scende a questa soglia (metri). */
export const TARGET_ACCURACY_M = 5;
/** Oltre questa precisione (metri) il punto è "da correggere": si suggerisce di spostarsi o di usare la mappa. */
export const GOOD_ACCURACY_M = 10;
/** Tempo massimo di ricerca del satellite migliore, poi si tiene la migliore lettura avuta. */
export const MAX_REFINE_MS = 10_000;
/** Senza alcuna lettura dopo questo tempo la posizione risulta non disponibile. */
export const NO_FIX_TIMEOUT_MS = 20_000;
/** Spostamento minimo (metri) del centro mappa oltre il quale il punto vale "posizionato a mano". */
export const MANUAL_MOVE_THRESHOLD_M = 0.5;

export interface GpsFix {
  point: Point;
  /** Raggio di incertezza (metri) dichiarato dal dispositivo. */
  accuracyM: number;
}

export type AccuracyQuality = 'good' | 'poor';

function isValidAccuracy(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

/** Un nuovo rilevamento sostituisce il migliore solo se è valido e più preciso (a parità resta il primo). */
export function isBetterFix(best: GpsFix | null, candidate: GpsFix): boolean {
  if (!isValidAccuracy(candidate.accuracyM)) return false;
  return best === null || candidate.accuracyM < best.accuracyM;
}

/** Tiene la migliore lettura tra quelle ricevute. */
export function pickBestFix(best: GpsFix | null, candidate: GpsFix): GpsFix | null {
  return isBetterFix(best, candidate) ? candidate : best;
}

/** True quando la ricerca è finita: precisione raggiunta, tempo massimo scaduto o nessuna lettura. */
export function isSearchDone(best: GpsFix | null, elapsedMs: number): boolean {
  if (best) return best.accuracyM <= TARGET_ACCURACY_M || elapsedMs >= MAX_REFINE_MS;
  return elapsedMs >= NO_FIX_TIMEOUT_MS;
}

/** "good" fino a 10 m; oltre, la posizione va ricontrollata. */
export function accuracyQuality(accuracyM: number): AccuracyQuality {
  return accuracyM <= GOOD_ACCURACY_M ? 'good' : 'poor';
}

/** Metri tra due punti (formula dell'emisenoverso): serve a capire se l'utente ha spostato la mappa. */
export function distanceM(a: Point, b: Point): number {
  const R = 6_371_008.8;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Il punto è stato messo a mano se il centro mappa si è mosso oltre la soglia. */
export function wasMovedByHand(initial: Point, final: Point): boolean {
  return distanceM(initial, final) > MANUAL_MOVE_THRESHOLD_M;
}

/** Valore da inviare come `accuracy_m`: solo per il GPS; messo a mano o sconosciuto = null. Un decimale. */
export function accuracyForSubmit(
  location: { source: 'gps' | 'manual'; accuracyM: number | null },
): number | null {
  if (location.source !== 'gps') return null;
  const value = location.accuracyM;
  if (value === null || !isValidAccuracy(value)) return null;
  return Math.round(value * 10) / 10;
}

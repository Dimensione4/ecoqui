'use client';

import { useEffect, useState } from 'react';
import { browserReportsApi, type Point, type Report } from '@/lib/api';

export type NearbyStatus = 'loading' | 'ready' | 'error';

/**
 * Segnalazioni attorno a un punto. Aspetta che la mappa si fermi (debounce) e annulla le richieste superate.
 * Mantiene l'ultimo elenco valido se una richiesta fallisce.
 */
export function useNearbyReports(
  center: Point,
  radiusM = 3000,
  debounceMs = 400,
  limit?: number,
) {
  const [state, setState] = useState<{ status: NearbyStatus; reports: Report[] }>({
    status: 'loading',
    reports: [],
  });
  const [attempt, setAttempt] = useState(0);
  const { lat, lon } = center;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      browserReportsApi
        .listNearby({ center: { lat, lon }, radiusM, limit, signal: controller.signal })
        .then((reports) => setState({ status: 'ready', reports }))
        .catch(() => {
          if (controller.signal.aborted) return;
          setState((previous) => ({ status: 'error', reports: previous.reports }));
        });
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [lat, lon, radiusM, debounceMs, limit, attempt]);

  return { ...state, reload: () => setAttempt((n) => n + 1) };
}

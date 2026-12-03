'use client';

import { useEffect, useState } from 'react';
import {
  browserCentresApi,
  isApiError,
  type CollectionCentres,
  type Point,
} from '@/lib/api';

/**
 * idle = nessun punto; loading = richiesta in corso; unavailable = l'API non ha ancora l'endpoint (404);
 * error = rete o server.
 */
export type CentresStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error';

interface Result {
  key: string;
  status: 'ready' | 'unavailable' | 'error';
  data: CollectionCentres | null;
  /** Momento della risposta: serve a mostrare gli orari "di oggi" senza chiamare Date in render. */
  at: Date;
}

/** Centri di raccolta vicino a un punto (richiesta annullata se il punto cambia o il componente esce). */
export function useCollectionCentres(point: Point | null, radiusM?: number) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const lat = point?.lat;
  const lon = point?.lon;
  const key = lat === undefined || lon === undefined ? null : `${lat}|${lon}|${radiusM ?? ''}|${attempt}`;

  useEffect(() => {
    if (lat === undefined || lon === undefined || key === null) return;
    const controller = new AbortController();
    browserCentresApi
      .findNear({ lat, lon }, { radiusM, signal: controller.signal })
      .then((data) => setResult({ key, status: 'ready', data, at: new Date() }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const status = isApiError(error) && error.isNotFound ? 'unavailable' : 'error';
        setResult({ key, status, data: null, at: new Date() });
      });
    return () => controller.abort();
  }, [lat, lon, radiusM, key]);

  const current = key !== null && result?.key === key ? result : null;
  const status: CentresStatus = key === null ? 'idle' : (current?.status ?? 'loading');
  return {
    status,
    data: current?.data ?? null,
    at: current?.at ?? null,
    retry: () => setAttempt((n) => n + 1),
  };
}

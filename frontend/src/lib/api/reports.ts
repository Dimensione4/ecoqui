import type { ApiClient } from './client';
import {
  nearbyReportsSchema,
  reportSchema,
  type CreateReportInput,
  type Point,
  type Report,
  type ReportStatus,
} from './schemas';

export interface NearbyParams {
  center: Point;
  radiusM: number;
  statuses?: readonly ReportStatus[];
  limit?: number;
  signal?: AbortSignal;
}

/** Gli id arrivano dall'URL: li accettiamo solo in una forma innocua prima di metterli in un percorso. */
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
export function isSafeReportId(id: string): boolean {
  return SAFE_ID.test(id);
}

type ReportAction = 'confirm' | 'take-charge' | 'cleaned' | 'close' | 'reject';

function action(
  client: ApiClient,
  id: string,
  name: ReportAction,
  options: { body?: FormData; json?: unknown; signal?: AbortSignal | undefined },
): Promise<Report> {
  if (!isSafeReportId(id)) {
    return Promise.reject(new RangeError('Identificativo segnalazione non valido'));
  }
  return client.request(`/v1/reports/${encodeURIComponent(id)}/${name}`, reportSchema, {
    method: 'POST',
    ...options,
  });
}

/**
 * Le foto arrivano come percorsi relativi all'API (`/v1/photos/<chiave>`): le rendiamo assolute.
 * Un URL già assoluto resta com'è.
 */
export function resolveApiUrl(baseUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
}

export function createReportsApi(client: ApiClient) {
  return {
    async listNearby({
      center,
      radiusM,
      statuses,
      limit,
      signal,
    }: NearbyParams): Promise<Report[]> {
      const data = await client.request('/v1/reports/nearby', nearbyReportsSchema, {
        query: { lat: center.lat, lon: center.lon, radius_m: radiusM, status: statuses, limit },
        signal,
      });
      return data.items;
    },

    async get(
      id: string,
      options: { signal?: AbortSignal; cache?: RequestCache } = {},
    ): Promise<Report> {
      if (!isSafeReportId(id)) {
        throw new RangeError('Identificativo segnalazione non valido');
      }
      return client.request(`/v1/reports/${encodeURIComponent(id)}`, reportSchema, options);
    },

    async create(input: CreateReportInput, signal?: AbortSignal): Promise<Report> {
      const form = new FormData();
      input.photos.forEach((photo) => form.append('photos', photo, photo.name));
      form.set('lat', String(input.location.lat));
      form.set('lon', String(input.location.lon));
      form.set('description', input.description.trim());
      // TODO(backend): POST /v1/reports oggi legge solo lat, lon, description e photos[]. Questi
      // tre campi sono ignorati finché l'adapter non li accetta (category_hint, severity, anonymous).
      form.set('category_hint', input.categoryHint);
      form.set('severity', input.severity);
      form.set('anonymous', String(input.anonymous));
      return client.request('/v1/reports', reportSchema, { method: 'POST', body: form, signal });
    },

    /** Conferma che il rifiuto è davvero lì (non vale per la propria segnalazione). */
    confirm(id: string, signal?: AbortSignal): Promise<Report> {
      return action(client, id, 'confirm', { signal });
    },

    /** Prende in carico la pulizia di una segnalazione verificata. */
    takeCharge(id: string, signal?: AbortSignal): Promise<Report> {
      return action(client, id, 'take-charge', { signal });
    },

    /** Segna come ripulita: la foto del dopo va nel campo file `photo`. */
    markCleaned(id: string, photo: File, signal?: AbortSignal): Promise<Report> {
      const form = new FormData();
      form.set('photo', photo, photo.name);
      return action(client, id, 'cleaned', { body: form, signal });
    },

    /** Chiude la segnalazione (solo Comune). */
    close(id: string, signal?: AbortSignal): Promise<Report> {
      return action(client, id, 'close', { signal });
    },

    /** Respinge con una motivazione da 1 a 500 caratteri (solo Comune). */
    reject(id: string, reason: string, signal?: AbortSignal): Promise<Report> {
      return action(client, id, 'reject', { json: { reason }, signal });
    },
  };
}

export type ReportsApi = ReturnType<typeof createReportsApi>;

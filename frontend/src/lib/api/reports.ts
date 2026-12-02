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

export function createReportsApi(client: ApiClient) {
  return {
    async listNearby({
      center,
      radiusM,
      statuses,
      limit,
      signal,
    }: NearbyParams): Promise<Report[]> {
      const data = await client.request('/v1/reports', nearbyReportsSchema, {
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
      form.set('category_hint', input.categoryHint);
      form.set('severity', input.severity);
      form.set('description', input.description.trim());
      form.set('anonymous', String(input.anonymous));
      return client.request('/v1/reports', reportSchema, { method: 'POST', body: form, signal });
    },
  };
}

export type ReportsApi = ReturnType<typeof createReportsApi>;

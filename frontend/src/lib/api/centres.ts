import { z } from 'zod';
import type { ApiClient } from './client';
import { clampRadius } from './reports';
import type { Point } from './schemas';

/**
 * Centri di raccolta (ecocentri): GET /v1/collection-centres?lat&lon&radius_m, pubblico.
 * Fonte di verità: backend (schemi CollectionCentresOut / CollectionCentreOut).
 */

const hhmm = z.string().regex(/^\d{2}:\d{2}$/);

/** Fascia oraria: `weekday` ISO (1 = lunedì … 7 = domenica). */
export const openingSlotSchema = z.object({
  weekday: z.number().int().min(1).max(7),
  opens: hhmm,
  closes: hhmm,
});
export type OpeningSlot = z.infer<typeof openingSlotSchema>;

export const collectionCentreSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  municipality_name: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
  }),
  distance_m: z.number().nonnegative(),
  opening_hours: z.array(openingSlotSchema),
  /** Orari come scritti nella fonte (OSM opening_hours), quando non sono strutturabili. */
  opening_hours_raw: z.string().nullable().optional(),
  open_now: z.boolean(),
  source: z.object({
    name: z.string(),
    url: z.string().nullable().optional(),
  }),
  /** Data (YYYY-MM-DD) dell'ultima verifica della scheda. */
  verified_on: z.string().nullable().optional(),
});
export type CollectionCentre = z.infer<typeof collectionCentreSchema>;

export const municipalityRefSchema = z.object({
  code: z.string(),
  name: z.string(),
});
export type MunicipalityRef = z.infer<typeof municipalityRefSchema>;

export const collectionCentresSchema = z.object({
  municipality: municipalityRefSchema.nullable(),
  centres: z.array(collectionCentreSchema),
});
export type CollectionCentres = z.infer<typeof collectionCentresSchema>;

export const DEFAULT_CENTRES_RADIUS_M = 15_000;

export function createCentresApi(client: ApiClient) {
  return {
    findNear(
      center: Point,
      options: { radiusM?: number; signal?: AbortSignal | undefined } = {},
    ): Promise<CollectionCentres> {
      return client.request('/v1/collection-centres', collectionCentresSchema, {
        query: {
          lat: center.lat,
          lon: center.lon,
          radius_m: clampRadius(options.radiusM ?? DEFAULT_CENTRES_RADIUS_M),
        },
        signal: options.signal,
      });
    },
  };
}

export type CentresApi = ReturnType<typeof createCentresApi>;

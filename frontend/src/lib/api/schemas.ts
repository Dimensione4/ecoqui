import { z } from 'zod';

/**
 * Schemi Zod del contratto /v1/reports.
 * Fonte di verità: backend/src/ecoqui/adapters/inbound/http/schemas.py (ReportOut, NearbyOut),
 * presenters.py ed errors.py. Nomi in snake_case, campo per campo come nel backend: se cambiano
 * lì, vanno cambiati qui (e nel test del payload di esempio in client.test.ts).
 */

export const WASTE_CATEGORIES = [
  'plastic',
  'paper',
  'glass',
  'metal',
  'organic',
  'residual',
  'bulky',
  'weee',
  'tyres',
  'construction',
  'hazardous',
  'mixed',
  'unknown',
] as const;
export const wasteCategorySchema = z.enum(WASTE_CATEGORIES);
export type WasteCategory = z.infer<typeof wasteCategorySchema>;

export const REPORT_STATUSES = [
  'submitted',
  'verified',
  'in_progress',
  'cleaned',
  'closed',
  'rejected',
] as const;
export const reportStatusSchema = z.enum(REPORT_STATUSES);
export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const volumeSchema = z.enum(['small', 'medium', 'large', 'very_large']);
export const packagingSchema = z.enum(['loose', 'bagged', 'container']);

export const DESTINATIONS = [
  'door_to_door',
  'collection_centre',
  'booked_pickup',
  'municipality',
  'do_not_touch',
] as const;
export const destinationSchema = z.enum(DESTINATIONS);

export const pointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type Point = z.infer<typeof pointSchema>;

/** LocationOut: la posizione è pubblicata con precisione di circa 1 m; `precise` distingue la versione esatta. */
export const locationSchema = pointSchema.extend({
  precise: z.boolean(),
});
export type ReportLocation = z.infer<typeof locationSchema>;

/** Avatar 3D scelti dai cittadini (file in public/icons3d/avatars/<chiave>.webp). */
export const AVATAR_KEYS = [
  'seedling',
  'deciduous_tree',
  'recycling',
  'broom',
  'leaf',
  'sunflower',
  'hedgehog',
  'fox',
  'owl',
  'honeybee',
  'turtle',
  'globe',
] as const;
export type AvatarKey = (typeof AVATAR_KEYS)[number];
export const DEFAULT_AVATAR: AvatarKey = 'seedling';
export const DEFAULT_REPORTER_NAME = 'Un cittadino';

export function isAvatarKey(value: unknown): value is AvatarKey {
  return typeof value === 'string' && (AVATAR_KEYS as readonly string[]).includes(value);
}

/**
 * ReporterOut: firma pubblica di chi ha segnalato (nome scelto + avatar, mai l'identità).
 * Tollerante: se manca o è malformata (backend più vecchio) si usa "Un cittadino" col seme;
 * un avatar sconosciuto (nuovo sul server, non ancora nel client) diventa `seedling`.
 */
export const reporterSchema = z.preprocess(
  (raw) => {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const name = typeof r.display_name === 'string' ? r.display_name.trim().slice(0, 60) : '';
    return {
      display_name: name || DEFAULT_REPORTER_NAME,
      avatar: isAvatarKey(r.avatar) ? r.avatar : DEFAULT_AVATAR,
    };
  },
  z.object({ display_name: z.string(), avatar: z.enum(AVATAR_KEYS) }),
);
export type Reporter = z.infer<typeof reporterSchema>;

/** ClassificationOut. */
export const classificationSchema = z.object({
  category: wasteCategorySchema,
  confidence: z.number().min(0).max(1),
  volume: volumeSchema,
  packaging: packagingSchema,
  labels: z.array(z.string()),
  by_human: z.boolean(),
  needs_human_review: z.boolean(),
  model_version: z.string(),
  /** Una frase breve in italiano scritta dall'AI (max 140 caratteri); assente/`null` se non c'è. */
  summary: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() ? v.trim() : null),
    z.string().nullable(),
  ),
});
export type Classification = z.infer<typeof classificationSchema>;

/** AdviceOut. */
export const adviceSchema = z.object({
  destination: destinationSchema,
  citizen_can_handle: z.boolean(),
  i18n_key: z.string(),
  safety_notes: z.array(z.string()),
});
export type Advice = z.infer<typeof adviceSchema>;

/** Date ISO 8601 emesse da Pydantic (con `Z` o offset). */
const isoDateTime = z.iso.datetime({ offset: true });

/** ReportOut. Tutti i campi sono sempre presenti nel JSON (i nullable valgono `null`). */
export const reportSchema = z.object({
  id: z.string().min(1).max(64),
  status: reportStatusSchema,
  location: locationSchema,
  description: z.string(),
  /** Precisione (metri) della posizione dichiarata da chi ha segnalato; `null` = posizionata a mano. */
  accuracy_m: z.number().nonnegative().nullable().optional(),
  /** Percorsi relativi all'API (`/v1/photos/<chiave>`): vedi `resolveApiUrl`. */
  photo_urls: z.array(z.string()),
  after_photo_url: z.string().nullable(),
  classification: classificationSchema.nullable(),
  reporter: reporterSchema,
  needs_human_review: z.boolean(),
  is_hazardous: z.boolean(),
  priority: z.number().int().nullable(),
  advice: adviceSchema.nullable(),
  confirmations: z.number().int().nonnegative(),
  submitted_at: isoDateTime,
  updated_at: isoDateTime,
  cleaned_at: isoDateTime.nullable(),
  rejection_reason: z.string().nullable(),
  /** Relativi a chi chiede (sempre false se anonimo): non rivelano l'identità di nessuno. */
  is_mine: z.boolean(),
  confirmed_by_me: z.boolean(),
  assigned_to_me: z.boolean(),
  /** Valorizzati solo per Comune/admin, altrimenti `null`. */
  reporter_id: z.string().nullable(),
  assignee_id: z.string().nullable(),
});
export type Report = z.infer<typeof reportSchema>;

/** NearbyOut. */
export const nearbyReportsSchema = z.object({
  items: z.array(reportSchema),
});
export type NearbyReports = z.infer<typeof nearbyReportsSchema>;

/** Busta d'errore uniforme del backend: { error: { code, message } }. */
export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});

export const SEVERITIES = ['low', 'medium', 'critical'] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Categoria scelta dall'utente nel wizard: un suggerimento, la classificazione la fa l'AI. */
export const CATEGORY_HINTS = ['plastic', 'weee', 'hazardous', 'bulky', 'other'] as const;
export type CategoryHint = (typeof CATEGORY_HINTS)[number];

/** Corpo di POST /v1/reports/{id}/classification. */
export const reclassifySchema = z.object({
  category: wasteCategorySchema,
  volume: volumeSchema,
  packaging: packagingSchema,
});
export type ReclassifyInput = z.infer<typeof reclassifySchema>;

/** Lunghezza massima del motivo di rifiuto (MAX_REASON del backend). */
export const MAX_REASON = 500;

export interface CreateReportInput {
  photos: File[];
  location: Point;
  categoryHint: CategoryHint;
  severity: Severity;
  description: string;
  /** Precisione GPS (metri); `null`/assente se il punto è stato messo a mano. */
  accuracyM?: number | null;
}

import { z } from 'zod';

/**
 * Schemi Zod del contratto /v1/reports.
 * Allineati al dominio del backend (WasteCategory, ReportStatus, Volume, Packaging, DisposalAdvice).
 * L'adapter HTTP del backend non è ancora scritto: la forma JSON qui sotto è la proposta del frontend
 * (snake_case, lat/lon, date ISO 8601) e va confermata/aggiornata quando arriva l'OpenAPI.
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

export const classificationSchema = z.object({
  category: wasteCategorySchema,
  confidence: z.number().min(0).max(1),
  volume: volumeSchema,
  packaging: packagingSchema,
  needs_human_review: z.boolean().default(false),
});

export const adviceSchema = z.object({
  destination: destinationSchema,
  citizen_can_handle: z.boolean(),
  i18n_key: z.string(),
  safety_notes: z.array(z.string()).default([]),
});

export const reportSchema = z.object({
  id: z.string().min(1).max(64),
  status: reportStatusSchema,
  /** Posizione già arrotondata (~100 m) per le viste pubbliche. */
  location: pointSchema,
  description: z.string().default(''),
  submitted_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  photo_urls: z.array(z.url()).default([]),
  classification: classificationSchema.nullable().default(null),
  priority: z.number().nullable().default(null),
  advice: adviceSchema.nullable().default(null),
  confirmations: z.number().int().nonnegative().default(0),
});
export type Report = z.infer<typeof reportSchema>;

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

export interface CreateReportInput {
  photos: File[];
  location: Point;
  categoryHint: CategoryHint;
  severity: Severity;
  description: string;
  anonymous: boolean;
}

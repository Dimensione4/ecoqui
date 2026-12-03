import type { ExpressionSpecification } from 'maplibre-gl';
import { AVATAR_KEYS, DEFAULT_AVATAR, type AvatarKey } from '@/features/profile-avatar/avatars';
import { REPORT_STATUSES } from '@/lib/api/schemas';
import { statusColors, colors } from '@/lib/design/tokens';

/**
 * Parti pure dei segnaposto (pin) delle segnalazioni: chiavi delle immagini e espressioni MapLibre.
 * Il disegno su canvas sta in pin-images.ts (solo browser).
 */

export const PIN_PREFIX = 'pin-';
const HAZARD_SUFFIX = '-h';

/** Stati che si vedono attenuati sulla mappa (risolti o respinti). */
export const FADED_STATUSES = ['closed', 'rejected', 'cleaned'] as const;

export interface PinSpec {
  avatar: AvatarKey;
  status: string;
  hazard: boolean;
}

/** Id dell'immagine registrata nella mappa: `pin-<avatar>-<stato>[-h]`. */
export function pinImageId({ avatar, status, hazard }: PinSpec): string {
  return `${PIN_PREFIX}${avatar}-${status}${hazard ? HAZARD_SUFFIX : ''}`;
}

/** Inverso di `pinImageId`; `null` se non è un pin valido (avatar o stato sconosciuti). */
export function parsePinImageId(id: string): PinSpec | null {
  if (!id.startsWith(PIN_PREFIX)) return null;
  let rest = id.slice(PIN_PREFIX.length);
  const hazard = rest.endsWith(HAZARD_SUFFIX);
  if (hazard) rest = rest.slice(0, -HAZARD_SUFFIX.length);
  // I separatori sono '-', le chiavi usano '_': la divisione è sempre in due parti.
  const parts = rest.split('-');
  if (parts.length !== 2) return null;
  const [avatar, status] = parts as [string, string];
  if (!(AVATAR_KEYS as readonly string[]).includes(avatar)) return null;
  if (!(REPORT_STATUSES as readonly string[]).includes(status)) return null;
  return { avatar: avatar as AvatarKey, status, hazard };
}

/** Colore dell'anello/punta del pin (token status.*). */
export function pinStatusColor(status: string): string {
  return (statusColors as Record<string, string>)[status.replace('_', '-')] ?? colors.outline;
}

const expr = (value: unknown) => value as ExpressionSpecification;

/** `icon-image`: costruisce l'id dalle proprietà `avatar`, `status` e `hazard` della feature. */
export function pinIconExpression(): ExpressionSpecification {
  return expr([
    'concat',
    PIN_PREFIX,
    ['coalesce', ['get', 'avatar'], DEFAULT_AVATAR],
    '-',
    ['coalesce', ['get', 'status'], 'submitted'],
    ['case', ['==', ['get', 'hazard'], true], HAZARD_SUFFIX, ''],
  ]);
}

/** `icon-size` per zoom; il pin selezionato è un po' più grande. */
export function pinSizeExpression(selectedId: string | null): ExpressionSpecification {
  const selected = ['==', ['get', 'id'], selectedId ?? ''];
  const pick = (normal: number, big: number) =>
    selectedId ? ['case', selected, big, normal] : normal;
  return expr(['interpolate', ['linear'], ['zoom'], 10, pick(0.7, 0.9), 16, pick(0.95, 1.2)]);
}

/** Il pin selezionato si disegna sopra gli altri. */
export function pinSortKeyExpression(selectedId: string | null): ExpressionSpecification {
  return expr(selectedId ? ['case', ['==', ['get', 'id'], selectedId], 10, 0] : 0);
}

/** Le segnalazioni chiuse o respinte restano visibili ma attenuate. */
export function pinOpacityExpression(): ExpressionSpecification {
  return expr(['match', ['get', 'status'], [...FADED_STATUSES], 0.6, 1]);
}

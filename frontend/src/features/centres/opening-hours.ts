import type { OpeningSlot, Point } from '@/lib/api';

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Giorno della settimana ISO (1 = lunedì … 7 = domenica) nel fuso orario locale del dispositivo. */
export function isoWeekday(date: Date): Weekday {
  const day = date.getDay(); // 0 = domenica
  return (day === 0 ? 7 : day) as Weekday;
}

function byOpening(a: OpeningSlot, b: OpeningSlot): number {
  return a.opens.localeCompare(b.opens);
}

/** Fasce di un giorno, in ordine di apertura. */
export function slotsForDay(hours: readonly OpeningSlot[], weekday: number): OpeningSlot[] {
  return hours.filter((slot) => slot.weekday === weekday).sort(byOpening);
}

/** "08:00–12:00, 14:00–18:00"; null se quel giorno non ci sono fasce (chiuso). */
export function formatSlots(slots: readonly OpeningSlot[]): string | null {
  if (slots.length === 0) return null;
  return [...slots]
    .sort(byOpening)
    .map((slot) => `${slot.opens}–${slot.closes}`)
    .join(', ');
}

/** Orari di oggi (null = chiuso tutto il giorno o orari non noti). */
export function todayHours(hours: readonly OpeningSlot[], now: Date): string | null {
  return formatSlots(slotsForDay(hours, isoWeekday(now)));
}

/** Settimana completa, lunedì → domenica; `text` null = chiuso. */
export function weekSchedule(
  hours: readonly OpeningSlot[],
): Array<{ weekday: Weekday; text: string | null }> {
  return WEEKDAYS.map((weekday) => ({ weekday, text: formatSlots(slotsForDay(hours, weekday)) }));
}

/** Distanza leggibile in km con una cifra decimale ("0,2 km", "1,3 km"). */
export function formatDistanceKm(distanceM: number, locale = 'it'): string {
  const km = Math.max(0, distanceM) / 1000;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(km);
  return `${formatted} km`;
}

/** "2026-12-03" → "3/12/2026" (senza passare da Date: nessun errore di fuso orario). */
export function formatVerifiedDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return `${Number(match[3])}/${Number(match[2])}/${match[1]}`;
}

/**
 * Indicazioni stradali verso il centro. URL universale documentato di Google Maps: sul telefono
 * apre l'app di navigazione (Google Maps o, se manca, il browser) con la destinazione già impostata.
 */
export function directionsUrl(point: Point): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lon}`;
}

/** Accetta solo http(s): il link alla fonte arriva dall'API e non deve poter essere "javascript:". */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

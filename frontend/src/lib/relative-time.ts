/**
 * Tempo relativo in italiano ("adesso", "5 minuti fa", "ieri", "2 settimane fa") con Intl.
 * Funzione pura: `now` è un parametro, così i test non dipendono dall'orologio.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface RelativeTimeOptions {
  locale?: string;
  /** Fuso per la data assoluta (solo test); di default quello del dispositivo. */
  timeZone?: string;
}

/** Ora corrente (isolata qui: i componenti non chiamano `Date.now` direttamente nel render). */
export function nowMs(): number {
  return Date.now();
}

const NOW_LABEL: Record<string, string> = { it: 'adesso', en: 'just now' };

/**
 * - meno di un minuto (o data nel futuro per orologi sfasati): "adesso"
 * - fino a 59 minuti: "N minuti fa"; fino a 23 ore: "N ore fa"
 * - 1 giorno: "ieri"; 2-6 giorni: "N giorni fa"; 1-3 settimane: "N settimane fa"
 * - oltre le 4 settimane: la data ("3 nov 2026").
 */
export function formatRelativeTime(
  isoDate: string,
  now: number = Date.now(),
  { locale = 'it', timeZone }: RelativeTimeOptions = {},
): string {
  const then = new Date(isoDate).getTime();
  if (Number.isNaN(then)) return '';
  const diff = now - then;
  if (diff < MINUTE) return NOW_LABEL[locale] ?? 'adesso';

  const always = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  if (diff < HOUR) return always.format(-Math.floor(diff / MINUTE), 'minute');
  if (diff < DAY) return always.format(-Math.floor(diff / HOUR), 'hour');

  const days = Math.floor(diff / DAY);
  if (days === 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-1, 'day');
  if (days < 7) return always.format(-days, 'day');
  if (days < 28) return always.format(-Math.floor(days / 7), 'week');

  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(then);
}

/** "±8 m" se la posizione ha una precisione dichiarata, altrimenti `null`. */
export function formatAccuracy(accuracyM: number | null | undefined): string | null {
  if (accuracyM == null || !Number.isFinite(accuracyM) || accuracyM < 0) return null;
  return `±${Math.max(1, Math.round(accuracyM))} m`;
}

import type { Report, ReportStatus, WasteCategory } from '@/lib/api/schemas';

/** Categoria "in vista": quella classificata, altrimenti `unknown`. */
export function categoryOf(report: Report): WasteCategory {
  return report.classification?.category ?? 'unknown';
}

export type CategoryFilter = 'all' | WasteCategory;

/** Conteggio per categoria (solo quelle presenti), dalla più numerosa. */
export function countByCategory(reports: readonly Report[]): Array<[WasteCategory, number]> {
  const counts = new Map<WasteCategory, number>();
  for (const report of reports) {
    const category = categoryOf(report);
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function filterByCategory(reports: readonly Report[], filter: CategoryFilter): Report[] {
  return filter === 'all' ? [...reports] : reports.filter((r) => categoryOf(r) === filter);
}

/** Stati "aperti": ancora da risolvere. */
export const OPEN_STATUSES: readonly ReportStatus[] = ['submitted', 'verified', 'in_progress'];

export function isOpen(report: Report): boolean {
  return OPEN_STATUSES.includes(report.status);
}

export interface ReportsSummary {
  total: number;
  open: number;
  toVerify: number;
  inProgress: number;
  cleaned: number;
  hazardous: number;
}

/** Numeri veri, calcolati sulle segnalazioni caricate (nessuna stima). */
export function summarize(reports: readonly Report[]): ReportsSummary {
  const summary: ReportsSummary = {
    total: reports.length,
    open: 0,
    toVerify: 0,
    inProgress: 0,
    cleaned: 0,
    hazardous: 0,
  };
  for (const report of reports) {
    if (isOpen(report)) summary.open += 1;
    if (report.status === 'submitted') summary.toVerify += 1;
    if (report.status === 'in_progress') summary.inProgress += 1;
    if (report.status === 'cleaned' || report.status === 'closed') summary.cleaned += 1;
    if (report.is_hazardous && isOpen(report)) summary.hazardous += 1;
  }
  return summary;
}

/** Coda prioritaria: prima i pericolosi, poi la priorità più alta, poi i più recenti. Solo aperte. */
export function priorityQueue(reports: readonly Report[]): Report[] {
  return reports
    .filter(isOpen)
    .sort(
      (a, b) =>
        Number(b.is_hazardous) - Number(a.is_hazardous) ||
        (b.priority ?? -1) - (a.priority ?? -1) ||
        b.submitted_at.localeCompare(a.submitted_at),
    );
}

export type QueueFilter = 'all' | 'hazardous' | 'toVerify';

export function filterQueue(queue: readonly Report[], filter: QueueFilter): Report[] {
  if (filter === 'hazardous') return queue.filter((r) => r.is_hazardous);
  if (filter === 'toVerify') return queue.filter((r) => r.status === 'submitted');
  return [...queue];
}

/** "18 min fa" / "2 h fa" / "3 giorni fa" come valori per i messaggi (ICU plural nelle traduzioni). */
export function timeAgo(
  isoDate: string,
  now: number = Date.now(),
): { unit: 'minutes' | 'hours' | 'days'; value: number } {
  const diffMs = Math.max(0, now - new Date(isoDate).getTime());
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return { unit: 'minutes', value: Math.max(1, minutes) };
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return { unit: 'hours', value: hours };
  return { unit: 'days', value: Math.floor(hours / 24) };
}

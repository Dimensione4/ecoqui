import type { ReportStatus } from '@/lib/api/schemas';

/**
 * Solo le segnalazioni già moderate possono finire nei motori di ricerca: una appena inviata
 * (`submitted`) non è stata verificata e una respinta (`rejected`) non deve comparire.
 */
const INDEXABLE: ReadonlySet<ReportStatus> = new Set<ReportStatus>([
  'verified',
  'in_progress',
  'cleaned',
  'closed',
]);

export function isIndexableStatus(status: ReportStatus): boolean {
  return INDEXABLE.has(status);
}

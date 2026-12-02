import type { ReportStatus } from '@/lib/api/schemas';

/** Tappe del percorso di una segnalazione (la respinta è fuori percorso). */
export const TIMELINE_STEPS = ['submitted', 'verified', 'in_progress', 'cleaned'] as const;
export type TimelineStep = (typeof TIMELINE_STEPS)[number];

export type StepState = 'done' | 'current' | 'todo';

/** Stato di ogni tappa: quelle prima dello stato attuale sono fatte. `closed` = tutto fatto. */
export function timelineStates(status: ReportStatus): Array<{ step: TimelineStep; state: StepState }> {
  if (status === 'rejected') {
    return TIMELINE_STEPS.map((step) => ({ step, state: 'todo' as const }));
  }
  const current = status === 'closed' ? TIMELINE_STEPS.length : TIMELINE_STEPS.indexOf(status);
  return TIMELINE_STEPS.map((step, index) => ({
    step,
    state: index < current ? 'done' : index === current ? 'current' : 'todo',
  }));
}

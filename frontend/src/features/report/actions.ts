import type { ReportStatus } from '@/lib/api/schemas';

export type ActionName = 'confirm' | 'takeCharge' | 'close';

/** Quali azioni offrire per uno stato. L'ultima parola è del backend: qui solo l'interfaccia. */
export function availableActions(status: ReportStatus, authority: boolean): ActionName[] {
  const actions: ActionName[] = [];
  if (status === 'submitted' || status === 'verified') actions.push('confirm');
  if (status === 'verified') actions.push('takeCharge');
  if (status === 'cleaned' && authority) actions.push('close');
  return actions;
}

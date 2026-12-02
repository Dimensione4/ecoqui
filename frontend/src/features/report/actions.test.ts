import { describe, expect, it } from 'vitest';
import { availableActions } from './actions';

describe('azioni disponibili su una segnalazione', () => {
  it('segnalata: solo la conferma della comunità', () => {
    expect(availableActions('submitted', false)).toEqual(['confirm']);
  });

  it('verificata: conferma e presa in carico', () => {
    expect(availableActions('verified', false)).toEqual(['confirm', 'takeCharge']);
  });

  it('ripulita: la chiusura solo per il Comune', () => {
    expect(availableActions('cleaned', false)).toEqual([]);
    expect(availableActions('cleaned', true)).toEqual(['close']);
  });

  it('in carico, chiusa e respinta: nessuna azione', () => {
    for (const status of ['in_progress', 'closed', 'rejected'] as const) {
      expect(availableActions(status, true)).toEqual([]);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { timelineStates } from './timeline';

const states = (status: Parameters<typeof timelineStates>[0]) =>
  timelineStates(status).map((s) => s.state);

describe('percorso di una segnalazione', () => {
  it('segnalata: la prima tappa è quella attuale', () => {
    expect(states('submitted')).toEqual(['current', 'todo', 'todo', 'todo']);
  });

  it('in carico: due fatte, una attuale, una da fare', () => {
    expect(states('in_progress')).toEqual(['done', 'done', 'current', 'todo']);
  });

  it('chiusa: tutte fatte; respinta: nessuna', () => {
    expect(states('closed')).toEqual(['done', 'done', 'done', 'done']);
    expect(states('rejected')).toEqual(['todo', 'todo', 'todo', 'todo']);
  });
});

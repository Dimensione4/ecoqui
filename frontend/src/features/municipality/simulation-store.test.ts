import { describe, expect, it } from 'vitest';
import { parseSimulation } from './simulation-store';

describe('parseSimulation', () => {
  it('stringa vuota o rovinata = spento', () => {
    expect(parseSimulation('').on).toBe(false);
    expect(parseSimulation('{non json').on).toBe(false);
  });

  it('legge stato, scenario e istante', () => {
    expect(parseSimulation('{"on":true,"scenario":"afterFair","since":1764756000000}')).toEqual({
      on: true,
      scenario: 'afterFair',
      since: 1764756000000,
    });
  });

  it('uno scenario sconosciuto torna a "settimana tipo"; senza istante non si accende', () => {
    expect(parseSimulation('{"on":true,"scenario":"boh","since":5}').scenario).toBe('typicalWeek');
    expect(parseSimulation('{"on":true,"scenario":"afterFair"}').on).toBe(false);
  });
});

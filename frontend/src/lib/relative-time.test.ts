import { describe, expect, it } from 'vitest';
import { formatAccuracy, formatRelativeTime } from './relative-time';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('formatRelativeTime', () => {
  it('"adesso" sotto il minuto e per date nel futuro', () => {
    expect(formatRelativeTime(ago(10_000), NOW)).toBe('adesso');
    expect(formatRelativeTime(ago(-5 * MIN), NOW)).toBe('adesso');
  });

  it('minuti e ore', () => {
    expect(formatRelativeTime(ago(5 * MIN), NOW)).toBe('5 minuti fa');
    expect(formatRelativeTime(ago(MIN), NOW)).toBe('1 minuto fa');
    expect(formatRelativeTime(ago(2 * HOUR + 10 * MIN), NOW)).toBe('2 ore fa');
    expect(formatRelativeTime(ago(23 * HOUR), NOW)).toBe('23 ore fa');
  });

  it('ieri, giorni e settimane', () => {
    expect(formatRelativeTime(ago(30 * HOUR), NOW)).toBe('ieri');
    expect(formatRelativeTime(ago(3 * DAY), NOW)).toBe('3 giorni fa');
    expect(formatRelativeTime(ago(14 * DAY), NOW)).toBe('2 settimane fa');
    expect(formatRelativeTime(ago(7 * DAY), NOW)).toBe('1 settimana fa');
  });

  it('oltre le 4 settimane mostra la data', () => {
    const out = formatRelativeTime('2026-10-03T12:00:00Z', NOW, { timeZone: 'UTC' });
    expect(out).toMatch(/3/);
    expect(out).toMatch(/ott/);
    expect(out).toMatch(/2026/);
  });

  it('data non valida: stringa vuota', () => {
    expect(formatRelativeTime('boh', NOW)).toBe('');
  });
});

describe('formatAccuracy', () => {
  it('formatta la precisione in metri', () => {
    expect(formatAccuracy(8.4)).toBe('±8 m');
    expect(formatAccuracy(0.2)).toBe('±1 m');
  });
  it('null se non dichiarata', () => {
    expect(formatAccuracy(null)).toBeNull();
    expect(formatAccuracy(undefined)).toBeNull();
  });
});

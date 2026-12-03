import { describe, expect, it } from 'vitest';
import type { OpeningSlot } from '@/lib/api';
import {
  directionsUrl,
  formatDistanceKm,
  formatSlots,
  formatVerifiedDate,
  isoWeekday,
  safeHttpUrl,
  slotsForDay,
  todayHours,
  weekSchedule,
} from './opening-hours';

const HOURS: OpeningSlot[] = [
  { weekday: 1, opens: '14:00', closes: '18:00' },
  { weekday: 1, opens: '08:00', closes: '12:00' },
  { weekday: 6, opens: '09:00', closes: '13:00' },
];

describe('giorno della settimana ISO', () => {
  it('lunedì = 1 e domenica = 7', () => {
    expect(isoWeekday(new Date(2026, 11, 7))).toBe(1); // lunedì 7 dicembre 2026
    expect(isoWeekday(new Date(2026, 11, 3))).toBe(4); // giovedì
    expect(isoWeekday(new Date(2026, 11, 6))).toBe(7); // domenica
  });
});

describe('orari di apertura', () => {
  it('ordina le fasce del giorno e le formatta', () => {
    expect(slotsForDay(HOURS, 1).map((s) => s.opens)).toEqual(['08:00', '14:00']);
    expect(formatSlots(slotsForDay(HOURS, 1))).toBe('08:00–12:00, 14:00–18:00');
  });

  it('un giorno senza fasce è chiuso (null)', () => {
    expect(formatSlots(slotsForDay(HOURS, 3))).toBeNull();
  });

  it('todayHours usa il giorno della data data', () => {
    expect(todayHours(HOURS, new Date(2026, 11, 7))).toBe('08:00–12:00, 14:00–18:00');
    expect(todayHours(HOURS, new Date(2026, 11, 8))).toBeNull();
    expect(todayHours(HOURS, new Date(2026, 11, 12))).toBe('09:00–13:00');
  });

  it('weekSchedule copre lunedì-domenica', () => {
    const week = weekSchedule(HOURS);
    expect(week.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(week[0]?.text).toBe('08:00–12:00, 14:00–18:00');
    expect(week[1]?.text).toBeNull();
    expect(week[5]?.text).toBe('09:00–13:00');
  });
});

describe('distanza, data e link', () => {
  it('formatta la distanza in km con virgola decimale', () => {
    expect(formatDistanceKm(1260)).toBe('1,3 km');
    expect(formatDistanceKm(180)).toBe('0,2 km');
    expect(formatDistanceKm(-5)).toBe('0,0 km');
  });

  it('formatta la data di verifica come g/m/aaaa', () => {
    expect(formatVerifiedDate('2026-12-03')).toBe('3/12/2026');
    expect(formatVerifiedDate('2026-01-15')).toBe('15/1/2026');
    expect(formatVerifiedDate(null)).toBeNull();
    expect(formatVerifiedDate('boh')).toBeNull();
  });

  it('costruisce il link Indicazioni (URL universale di Google Maps)', () => {
    expect(directionsUrl({ lat: 45.518, lon: 9.701 })).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=45.518,9.701',
    );
  });

  it('accetta solo link http(s) per la fonte', () => {
    expect(safeHttpUrl('https://example.org/a')).toBe('https://example.org/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('boh')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
});

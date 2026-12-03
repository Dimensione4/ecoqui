import { describe, expect, it } from 'vitest';
import type { Report } from '@/lib/api/schemas';
import {
  countByCategory,
  filterByCategory,
  filterQueue,
  priorityQueue,
  summarize,
  timeAgo,
} from './reports-view';

function report(over: Partial<Report> & { category?: string }): Report {
  const { category, ...rest } = over;
  return {
    id: 'r',
    status: 'submitted',
    location: { lat: 45.5, lon: 9.6, precise: false },
    description: '',
    photo_urls: [],
    after_photo_url: null,
    classification: category
      ? ({
          category,
          confidence: 0.9,
          volume: 'small',
          packaging: 'loose',
          labels: [],
          by_human: false,
          needs_human_review: false,
          model_version: 'x',
          summary: null,
        } as Report['classification'])
      : null,
    needs_human_review: false,
    is_hazardous: false,
    priority: null,
    advice: null,
    confirmations: 0,
    submitted_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    cleaned_at: null,
    rejection_reason: null,
    is_mine: false,
    confirmed_by_me: false,
    assigned_to_me: false,
    reporter_id: null,
    assignee_id: null,
    ...rest,
  } as Report;
}

describe('viste sulle segnalazioni', () => {
  const reports = [
    report({ id: 'a', category: 'plastic' }),
    report({ id: 'b', category: 'plastic', status: 'cleaned' }),
    report({ id: 'c', category: 'hazardous', is_hazardous: true, priority: 90 }),
    report({ id: 'd' }),
    report({ id: 'e', status: 'in_progress', priority: 10, submitted_at: '2026-12-02T08:00:00Z' }),
  ];

  it('conta per categoria (anche le non classificate) e filtra', () => {
    expect(countByCategory(reports)).toEqual([
      ['plastic', 2],
      ['unknown', 2],
      ['hazardous', 1],
    ]);
    expect(filterByCategory(reports, 'all')).toHaveLength(5);
    expect(filterByCategory(reports, 'plastic').map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('riassume con numeri veri: aperte, da verificare, in corso, ripulite, pericolose', () => {
    expect(summarize(reports)).toEqual({
      total: 5,
      open: 4,
      toVerify: 3,
      inProgress: 1,
      cleaned: 1,
      hazardous: 1,
    });
    expect(summarize([])).toEqual({
      total: 0,
      open: 0,
      toVerify: 0,
      inProgress: 0,
      cleaned: 0,
      hazardous: 0,
    });
  });

  it('la coda prioritaria ha prima i pericolosi, poi priorità e recenza, e solo le aperte', () => {
    const queue = priorityQueue(reports);
    expect(queue.map((r) => r.id)).toEqual(['c', 'e', 'a', 'd']);
    expect(filterQueue(queue, 'hazardous').map((r) => r.id)).toEqual(['c']);
    expect(filterQueue(queue, 'toVerify').map((r) => r.id)).toEqual(['c', 'a', 'd']);
    expect(filterQueue(queue, 'all')).toHaveLength(4);
  });

  it("calcola il tempo trascorso in minuti, ore e giorni", () => {
    const now = new Date('2026-12-02T12:00:00Z').getTime();
    expect(timeAgo('2026-12-02T11:42:00Z', now)).toEqual({ unit: 'minutes', value: 18 });
    expect(timeAgo('2026-12-02T12:00:00Z', now)).toEqual({ unit: 'minutes', value: 1 });
    expect(timeAgo('2026-12-02T09:00:00Z', now)).toEqual({ unit: 'hours', value: 3 });
    expect(timeAgo('2026-11-29T12:00:00Z', now)).toEqual({ unit: 'days', value: 3 });
  });
});

import { describe, expect, it } from 'vitest';
import { reportSchema } from '@/lib/api/schemas';
import {
  DEMO_CENTER,
  DEMO_DAYS,
  DEMO_RADIUS_M,
  DEMO_SCENARIOS,
  createRng,
  dailyCounts,
  distanceM,
  generateDemoReports,
  openByCategory,
  responseTime,
  visitingOrder,
} from './demo-data';

const NOW = Date.parse('2026-12-03T10:00:00Z');
const DAY = 86_400_000;

describe('createRng', () => {
  it('è riproducibile e resta in [0, 1)', () => {
    const a = createRng(7);
    const b = createRng(7);
    for (let i = 0; i < 50; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe.each(DEMO_SCENARIOS)('generateDemoReports(%s)', (scenario) => {
  const reports = generateDemoReports(scenario, NOW);

  it('è deterministico', () => {
    expect(generateDemoReports(scenario, NOW)).toEqual(reports);
  });

  it('produce segnalazioni valide per lo schema dell\'API', () => {
    expect(reports.length).toBeGreaterThanOrEqual(30);
    for (const report of reports) expect(() => reportSchema.parse(report)).not.toThrow();
  });

  it('gli id sono unici e riconoscibili come demo', () => {
    const ids = reports.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('demo-'))).toBe(true);
  });

  it('stanno entro circa 2 km da Bariano (con il gruppo concentrato entro 3 km)', () => {
    for (const r of reports) expect(distanceM(DEMO_CENTER, r.location)).toBeLessThanOrEqual(DEMO_RADIUS_M + 1000);
  });

  it('coprono gli ultimi 30 giorni, mai nel futuro', () => {
    for (const r of reports) {
      const age = (NOW - Date.parse(r.submitted_at)) / DAY;
      expect(age).toBeGreaterThanOrEqual(0);
      expect(age).toBeLessThanOrEqual(DEMO_DAYS);
      if (r.cleaned_at) expect(Date.parse(r.cleaned_at)).toBeLessThanOrEqual(NOW);
    }
  });

  it('ha un mix realistico: più categorie, più stati, almeno un pericoloso aperto', () => {
    expect(new Set(reports.map((r) => r.classification?.category)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(reports.map((r) => r.status)).size).toBeGreaterThanOrEqual(4);
    expect(reports.some((r) => r.is_hazardous)).toBe(true);
  });

  it('è ordinato dalla più recente', () => {
    const dates = reports.map((r) => r.submitted_at);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
});

describe('scenari', () => {
  it('dopo la sagra: molte segnalazioni recenti di plastica e vetro', () => {
    const fair = generateDemoReports('afterFair', NOW);
    const typical = generateDemoReports('typicalWeek', NOW);
    const recent = (list: typeof fair) => list.filter((r) => NOW - Date.parse(r.submitted_at) < 3 * DAY).length;
    expect(recent(fair)).toBeGreaterThan(recent(typical) + 10);
  });

  it('discarica abusiva: ingombranti, inerti e pericolosi in più', () => {
    const dump = generateDemoReports('illegalDump', NOW);
    const heavy = dump.filter((r) => ['bulky', 'construction', 'tyres', 'hazardous'].includes(r.classification!.category));
    expect(heavy.length).toBeGreaterThanOrEqual(10);
    expect(dump.filter((r) => r.is_hazardous).length).toBeGreaterThanOrEqual(2);
  });
});

describe('responseTime', () => {
  it('media delle ore tra segnalazione e pulizia', () => {
    const reports = generateDemoReports('typicalWeek', NOW);
    const r = responseTime(reports);
    expect(r.sample).toBeGreaterThan(5);
    expect(r.averageHours).toBeGreaterThan(2);
    expect(r.averageHours).toBeLessThan(24 * 8);
    expect(r.within48h).toBeGreaterThanOrEqual(0);
    expect(r.within48h).toBeLessThanOrEqual(1);
  });

  it('senza segnalazioni ripulite non inventa numeri', () => {
    expect(responseTime([])).toEqual({ averageHours: null, within48h: null, sample: 0 });
  });
});

describe('visitingOrder', () => {
  const reports = generateDemoReports('typicalWeek', NOW);
  const route = visitingOrder(reports);

  it('parte dal punto più vicino al municipio e usa solo segnalazioni aperte', () => {
    const open = reports.filter((r) => ['submitted', 'verified', 'in_progress'].includes(r.status));
    const nearest = Math.min(...open.map((r) => distanceM(DEMO_CENTER, r.location)));
    expect(route.stops[0]!.legM).toBeCloseTo(nearest, 3);
    expect(route.stops.every((s) => open.includes(s.report))).toBe(true);
  });

  it('ogni tappa è la più vicina tra quelle rimaste', () => {
    const open = reports.filter((r) => ['submitted', 'verified', 'in_progress'].includes(r.status));
    let here = DEMO_CENTER;
    const left = new Set(open);
    for (const stop of route.stops) {
      const min = Math.min(...[...left].map((r) => distanceM(here, r.location)));
      expect(stop.legM).toBeCloseTo(min, 3);
      left.delete(stop.report);
      here = stop.report.location;
    }
  });

  it('i totali sono cumulativi e coerenti', () => {
    const sum = route.stops.reduce((a, s) => a + s.legM, 0);
    expect(route.totalM).toBeCloseTo(sum, 3);
    expect(route.stops.at(-1)!.totalM).toBeCloseTo(sum, 3);
  });

  it('rispetta il limite di tappe ed è deterministico', () => {
    expect(visitingOrder(reports, DEMO_CENTER, 3).stops).toHaveLength(3);
    expect(visitingOrder(reports).stops.map((s) => s.report.id)).toEqual(route.stops.map((s) => s.report.id));
    expect(visitingOrder([]).stops).toEqual([]);
  });
});

describe('dailyCounts / openByCategory', () => {
  const reports = generateDemoReports('afterFair', NOW);
  it('dailyCounts: 30 giorni e somma pari al numero di segnalazioni', () => {
    const counts = dailyCounts(reports, NOW);
    expect(counts).toHaveLength(DEMO_DAYS);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(reports.length);
  });

  it('openByCategory: ordinato e somma pari alle aperte', () => {
    const rows = openByCategory(reports);
    const open = reports.filter((r) => ['submitted', 'verified', 'in_progress'].includes(r.status)).length;
    expect(rows.reduce((a, [, n]) => a + n, 0)).toBe(open);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1]![1]).toBeGreaterThanOrEqual(rows[i]![1]);
  });
});

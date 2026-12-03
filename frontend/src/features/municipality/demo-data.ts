import type { Point, Report, ReportStatus, WasteCategory } from '@/lib/api/schemas';
import { categoryOf, isOpen } from '@/features/map/reports-view';

/**
 * Dati dimostrativi per la "Modalità simulazione" della dashboard del Comune.
 * Tutto qui è puro e deterministico: stesso scenario + stesso `now` = stesse segnalazioni.
 * Niente rete, niente Date.now() nascosto, niente Math.random().
 */

/** Centro di Bariano (BG): il municipio è il punto di partenza dei giri. */
export const DEMO_CENTER: Point = { lat: 45.517, lon: 9.7 };
/** Le segnalazioni simulate stanno entro questo raggio dal centro. */
export const DEMO_RADIUS_M = 2000;
export const DEMO_DAYS = 30;

export const DEMO_SCENARIOS = ['typicalWeek', 'afterFair', 'illegalDump'] as const;
export type DemoScenario = (typeof DEMO_SCENARIOS)[number];

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Generatore pseudo-casuale mulberry32: piccolo, veloce, riproducibile. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Weights = ReadonlyArray<readonly [WasteCategory, number]>;

interface ScenarioSpec {
  seed: number;
  /** Rifiuti pericolosi (sempre aperti e recenti), sparsi nella zona: servono a mostrare la priorità massima. */
  hazardous: number;
  /** Segnalazioni sparse su tutta la zona. */
  scattered: number;
  scatteredWeights: Weights;
  /** Gruppo concentrato in un punto, in un periodo recente. */
  cluster?: {
    count: number;
    /** Distanza dal centro, in metri (est, nord). */
    offsetM: readonly [number, number];
    spreadM: number;
    maxAgeDays: number;
    weights: Weights;
  };
}

const TYPICAL: Weights = [
  ['residual', 7],
  ['plastic', 6],
  ['paper', 4],
  ['bulky', 4],
  ['organic', 3],
  ['glass', 3],
  ['metal', 2],
  ['weee', 2],
  ['construction', 2],
  ['tyres', 1],
  ['mixed', 3],
  ['unknown', 2],
];

const SCENARIOS: Record<DemoScenario, ScenarioSpec> = {
  typicalWeek: { seed: 20261203, hazardous: 2, scattered: 34, scatteredWeights: TYPICAL },
  afterFair: {
    seed: 20261204,
    hazardous: 2,
    scattered: 26,
    scatteredWeights: TYPICAL,
    cluster: {
      count: 28,
      offsetM: [450, 300],
      spreadM: 160,
      maxAgeDays: 3,
      weights: [
        ['plastic', 9],
        ['glass', 7],
        ['organic', 5],
        ['paper', 5],
        ['residual', 6],
        ['metal', 2],
      ],
    },
  },
  illegalDump: {
    seed: 20261205,
    hazardous: 3,
    scattered: 24,
    scatteredWeights: TYPICAL,
    cluster: {
      count: 14,
      offsetM: [-1100, -750],
      spreadM: 70,
      maxAgeDays: 6,
      weights: [
        ['bulky', 5],
        ['construction', 6],
        ['tyres', 4],
        ['weee', 3],
        ['mixed', 2],
      ],
    },
  },
};

const DESCRIPTIONS: Partial<Record<WasteCategory, readonly string[]>> = {
  plastic: ['Bottiglie e sacchetti vicino alla panchina.', 'Plastica sparsa lungo il marciapiede.'],
  paper: ['Scatoloni abbandonati accanto ai cassonetti.'],
  glass: ['Bottiglie rotte: attenzione ai vetri.', 'Vetro lasciato vicino alla campana piena.'],
  organic: ['Sacchi di umido fuori dal giorno di raccolta.'],
  residual: ['Sacchi neri lasciati sul bordo della strada.'],
  bulky: ['Divano e materasso lasciati accanto al fosso.', 'Mobile smontato sul ciglio della strada.'],
  weee: ['Televisore e piccoli elettrodomestici abbandonati.'],
  tyres: ['Quattro pneumatici nel fosso.'],
  construction: ['Macerie e mattoni davanti a un cancello.'],
  hazardous: ['Fusti sospetti e bidoni di vernice.', 'Lastre che potrebbero contenere amianto.'],
  mixed: ['Rifiuti di vario tipo in un cumulo.'],
};

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)] as T;
}

function weighted(weights: Weights, rng: () => number): WasteCategory {
  const total = weights.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [category, weight] of weights) {
    r -= weight;
    if (r < 0) return category;
  }
  return weights[weights.length - 1]![0];
}

/** Sposta un punto di (est, nord) metri. */
export function offsetPoint(origin: Point, eastM: number, northM: number): Point {
  const dLat = northM / 111_320;
  const dLon = eastM / (111_320 * Math.cos((origin.lat * Math.PI) / 180));
  return { lat: origin.lat + dLat, lon: origin.lon + dLon };
}

/** Distanza in metri (haversine). */
export function distanceM(a: Point, b: Point): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function statusFor(ageDays: number, rng: () => number): ReportStatus {
  const r = rng();
  if (ageDays < 1) return r < 0.85 ? 'submitted' : 'verified';
  if (ageDays < 4) return r < 0.4 ? 'submitted' : r < 0.75 ? 'verified' : r < 0.95 ? 'in_progress' : 'rejected';
  if (ageDays < 12) {
    return r < 0.15 ? 'submitted' : r < 0.35 ? 'verified' : r < 0.55 ? 'in_progress' : r < 0.93 ? 'cleaned' : 'rejected';
  }
  return r < 0.1 ? 'verified' : r < 0.18 ? 'in_progress' : r < 0.58 ? 'cleaned' : r < 0.9 ? 'closed' : 'rejected';
}

const VOLUME = ['small', 'medium', 'large', 'very_large'] as const;
const PACKAGING = ['loose', 'bagged', 'container'] as const;

const DEMO_AVATARS = ['seedling', 'fox', 'owl', 'turtle', 'sunflower', 'hedgehog'] as const;

function buildReport(
  index: number,
  category: WasteCategory,
  point: Point,
  ageDays: number,
  now: number,
  rng: () => number,
): Report {
  const hazardous = category === 'hazardous';
  // I pericolosi restano aperti: sono la priorità del giorno.
  const status = hazardous ? (rng() < 0.5 ? 'submitted' : 'verified') : statusFor(ageDays, rng);
  const submittedMs = now - ageDays * DAY;
  const done = status === 'cleaned' || status === 'closed';
  // Dalla segnalazione alla pulizia: da qualche ora a una decina di giorni, più lento per gli ingombranti.
  const responseHours = Math.min(
    ageDays * 24 - 1,
    (hazardous ? 6 : 8) + rng() * (category === 'bulky' || category === 'construction' ? 110 : 60),
  );
  const cleanedMs = done ? submittedMs + Math.max(2, responseHours) * HOUR : null;
  const updatedMs = cleanedMs ?? submittedMs + rng() * Math.max(1, ageDays * DAY * 0.5);
  const priority = hazardous
    ? 5
    : status === 'rejected'
      ? null
      : Math.min(4, 1 + Math.floor(rng() * 3) + (category === 'bulky' || category === 'construction' ? 1 : 0));
  const descriptions = DESCRIPTIONS[category];
  return {
    id: `demo-${String(index + 1).padStart(4, '0')}`,
    status,
    location: { lat: Number(point.lat.toFixed(5)), lon: Number(point.lon.toFixed(5)), precise: false },
    description: descriptions && rng() < 0.55 ? pick(descriptions, rng) : '',
    photo_urls: [],
    after_photo_url: null,
    classification: {
      category,
      confidence: Number((0.62 + rng() * 0.36).toFixed(2)),
      volume: pick(VOLUME, rng),
      packaging: pick(PACKAGING, rng),
      labels: [],
      by_human: false,
      needs_human_review: category === 'unknown',
      model_version: 'demo',
      summary: null,
    },
    // Firma dimostrativa deterministica (non consuma il generatore casuale).
    reporter: { display_name: 'Un cittadino', avatar: DEMO_AVATARS[index % DEMO_AVATARS.length] ?? 'seedling' },
    needs_human_review: category === 'unknown',
    is_hazardous: hazardous,
    priority,
    advice: null,
    confirmations: Math.floor(rng() * (hazardous ? 7 : 4)),
    submitted_at: new Date(submittedMs).toISOString(),
    updated_at: new Date(updatedMs).toISOString(),
    cleaned_at: cleanedMs === null ? null : new Date(cleanedMs).toISOString(),
    rejection_reason: status === 'rejected' ? 'Segnalazione duplicata (dato simulato)' : null,
    is_mine: false,
    confirmed_by_me: false,
    assigned_to_me: false,
    reporter_id: null,
    assignee_id: null,
  };
}

/**
 * Segnalazioni dimostrative attorno a Bariano, dagli ultimi 30 giorni a oggi.
 * `now` è un parametro per rendere il risultato riproducibile (nei test e a schermo).
 */
export function generateDemoReports(scenario: DemoScenario, now: number): Report[] {
  const spec = SCENARIOS[scenario];
  const rng = createRng(spec.seed);
  const reports: Report[] = [];

  for (let i = 0; i < spec.hazardous; i++) {
    const distance = Math.sqrt(rng()) * DEMO_RADIUS_M;
    const angle = rng() * 2 * Math.PI;
    const point = offsetPoint(DEMO_CENTER, Math.cos(angle) * distance, Math.sin(angle) * distance);
    reports.push(buildReport(reports.length, 'hazardous', point, 0.3 + rng() * 2.2, now, rng));
  }

  for (let i = 0; i < spec.scattered; i++) {
    const distance = Math.sqrt(rng()) * DEMO_RADIUS_M;
    const angle = rng() * 2 * Math.PI;
    const point = offsetPoint(DEMO_CENTER, Math.cos(angle) * distance, Math.sin(angle) * distance);
    // Più recenti più frequenti: age = 30 * u^1.4
    const ageDays = Math.max(0.05, DEMO_DAYS * rng() ** 1.4);
    reports.push(buildReport(reports.length, weighted(spec.scatteredWeights, rng), point, ageDays, now, rng));
  }

  if (spec.cluster) {
    const c = spec.cluster;
    for (let i = 0; i < c.count; i++) {
      const distance = Math.sqrt(rng()) * c.spreadM;
      const angle = rng() * 2 * Math.PI;
      const point = offsetPoint(
        DEMO_CENTER,
        c.offsetM[0] + Math.cos(angle) * distance,
        c.offsetM[1] + Math.sin(angle) * distance,
      );
      reports.push(
        buildReport(reports.length, weighted(c.weights, rng), point, Math.max(0.05, rng() * c.maxAgeDays), now, rng),
      );
    }
  }

  // Le più recenti per prime, come arrivano dall'API.
  return reports.sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
}

export interface ResponseTime {
  /** Ore medie tra segnalazione e pulizia, sulle segnalazioni già ripulite. */
  averageHours: number | null;
  /** Quota (0-1) ripulita entro 48 ore. */
  within48h: number | null;
  sample: number;
}

export function responseTime(reports: readonly Report[]): ResponseTime {
  const hours = reports
    .filter((r) => r.cleaned_at !== null)
    .map((r) => (new Date(r.cleaned_at as string).getTime() - new Date(r.submitted_at).getTime()) / HOUR);
  if (hours.length === 0) return { averageHours: null, within48h: null, sample: 0 };
  const sum = hours.reduce((a, b) => a + b, 0);
  return {
    averageHours: sum / hours.length,
    within48h: hours.filter((h) => h <= 48).length / hours.length,
    sample: hours.length,
  };
}

export interface RouteStop {
  report: Report;
  /** Metri dalla tappa precedente (o dal municipio per la prima). */
  legM: number;
  /** Metri percorsi dal municipio fino a questa tappa. */
  totalM: number;
}

export interface VisitingOrder {
  stops: RouteStop[];
  totalM: number;
}

/**
 * Giro di raccolta semplice: "vicino più vicino" a partire dal municipio. Non è il giro ottimo assoluto,
 * ma è spiegabile e basta per mostrare l'idea. A parità di distanza vince l'ordine di arrivo (deterministico).
 * Il ritorno al municipio non è incluso.
 */
export function visitingOrder(reports: readonly Report[], origin: Point = DEMO_CENTER, limit = 8): VisitingOrder {
  const pending = reports.filter(isOpen).map((report) => ({ report, point: report.location }));
  const stops: RouteStop[] = [];
  let here: Point = origin;
  let totalM = 0;
  while (pending.length > 0 && stops.length < limit) {
    let best = 0;
    let bestD = Infinity;
    pending.forEach((candidate, i) => {
      const d = distanceM(here, candidate.point);
      if (d < bestD - 1e-9) {
        bestD = d;
        best = i;
      }
    });
    const [next] = pending.splice(best, 1);
    totalM += bestD;
    stops.push({ report: next!.report, legM: bestD, totalM });
    here = next!.point;
  }
  return { stops, totalM };
}

/** Segnalazioni ricevute per giorno negli ultimi `days` giorni (l'ultimo elemento è oggi). */
export function dailyCounts(reports: readonly Report[], now: number, days = DEMO_DAYS): number[] {
  const counts = new Array<number>(days).fill(0);
  for (const report of reports) {
    const age = Math.floor((now - new Date(report.submitted_at).getTime()) / DAY);
    if (age >= 0 && age < days) counts[days - 1 - age]! += 1;
  }
  return counts;
}

/** Conteggio per categoria tra le aperte, ordinato dalla più numerosa (parità: ordine alfabetico). */
export function openByCategory(reports: readonly Report[]): Array<[WasteCategory, number]> {
  const counts = new Map<WasteCategory, number>();
  for (const report of reports) {
    if (!isOpen(report)) continue;
    const category = categoryOf(report);
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

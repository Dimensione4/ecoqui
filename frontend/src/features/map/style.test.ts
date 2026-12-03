import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GLYPHS_URL, DEFAULT_ORTHO_TILES_URL, DEFAULT_PMTILES_URL } from '@/lib/config';
import { colors, wasteColors } from '@/lib/design/tokens';
import {
  BASE_GROUP,
  GROUP_KEY,
  LABEL_LAYER_IDS,
  LAYER,
  SOURCE,
  buildMapStyle,
  categoryColorExpression,
  statusColor,
  toCollection,
} from './style';
import type { Report } from '@/lib/api/schemas';

const style = buildMapStyle({
  pmtilesUrl: DEFAULT_PMTILES_URL,
  glyphsUrl: DEFAULT_GLYPHS_URL,
  orthoTilesUrl: DEFAULT_ORTHO_TILES_URL,
});

describe('buildMapStyle', () => {
  it('ha id dei layer univoci e ogni layer punta a una sorgente esistente', () => {
    const ids = style.layers.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const layer of style.layers) {
      if ('source' in layer && layer.source) {
        expect(Object.keys(style.sources)).toContain(layer.source);
      }
    }
  });

  it("usa PMTiles per la base e dichiara l'attribuzione OpenStreetMap", () => {
    const base = style.sources[SOURCE.BASE];
    expect(base).toMatchObject({ type: 'vector' });
    expect(base && 'url' in base ? base.url : '').toBe(`pmtiles://${DEFAULT_PMTILES_URL}`);
    expect(base && 'attribution' in base ? base.attribution : '').toMatch(/OpenStreetMap/);
  });

  it("il satellite parte nascosto e dichiara l'attribuzione EOX/Copernicus", () => {
    const ortho = style.layers.find((l) => l.id === LAYER.ORTHO);
    expect(ortho?.layout).toMatchObject({ visibility: 'none' });
    const source = style.sources[SOURCE.ORTHO];
    const attribution = source && 'attribution' in source ? source.attribution : '';
    expect(attribution).toMatch(/Sentinel-2 cloudless/);
    expect(attribution).toMatch(/EOX IT Services GmbH/);
    expect(attribution).toMatch(/Copernicus Sentinel data/);
  });

  it('ha i glifi per le etichette e i colori derivano dai token', () => {
    expect(style.glyphs).toBe(DEFAULT_GLYPHS_URL);
    const background = style.layers.find((l) => l.id === 'background');
    expect(background && 'paint' in background ? background.paint : null).toMatchObject({
      'background-color': colors.background,
    });
  });

  it('sfondo e strade sono nel gruppo "base" (nascosto in satellite), rogge ed etichette no', () => {
    const find = (id: string) => style.layers.find((l) => l.id === id);
    expect(find('water')?.metadata).toMatchObject({ [GROUP_KEY]: BASE_GROUP });
    expect(find('roads-major')?.metadata).toMatchObject({ [GROUP_KEY]: BASE_GROUP });
    expect(find('roads-major-casing')?.metadata).toMatchObject({ [GROUP_KEY]: BASE_GROUP });
    expect(find('waterways')?.metadata).toBeUndefined();
  });

  it('in satellite restano le etichette (vie, località, POI): esistono e non sono nel gruppo base', () => {
    for (const id of LABEL_LAYER_IDS) {
      const layer = style.layers.find((l) => l.id === id);
      expect(layer?.type).toBe('symbol');
      expect(layer?.metadata).toBeUndefined();
    }
  });

  it("usa l'attribuzione e lo zoom della sorgente satellite scelta", () => {
    const custom = buildMapStyle({
      pmtilesUrl: DEFAULT_PMTILES_URL,
      glyphsUrl: DEFAULT_GLYPHS_URL,
      orthoTilesUrl: 'https://x.example/{z}/{y}/{x}',
      orthoMaxZoom: 19,
      orthoAttribution: 'Powered by Esri',
    });
    expect(custom.sources[SOURCE.ORTHO]).toMatchObject({
      maxzoom: 19,
      attribution: 'Powered by Esri',
      tileSize: 256,
    });
  });

  it('le segnalazioni sono clusterizzate', () => {
    const source = style.sources[SOURCE.REPORTS];
    expect(source).toMatchObject({ type: 'geojson', cluster: true });
    const ids = style.layers.map((l) => l.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        LAYER.REPORTS_CLUSTER,
        LAYER.REPORTS_CLUSTER_COUNT,
        LAYER.REPORTS_POINT,
      ]),
    );
  });
});

describe('segnaposto', () => {
  it('il layer dei pin è un symbol con icona ancorata in basso e parte nascosto', () => {
    const pin = style.layers.find((l) => l.id === LAYER.REPORTS_PIN);
    expect(pin?.type).toBe('symbol');
    expect(pin?.layout).toMatchObject({
      visibility: 'none',
      'icon-anchor': 'bottom',
      'icon-allow-overlap': true,
    });
    // il cerchio di ripiego resta visibile finché i pin non sono attivati
    const circle = style.layers.find((l) => l.id === LAYER.REPORTS_POINT);
    expect(circle?.layout?.visibility).not.toBe('none');
  });
});

describe('toCollection', () => {
  const base = {
    id: 'r1',
    status: 'in_progress',
    location: { lat: 45.5, lon: 9.7, precise: false },
    description: 'testo libero dell’utente',
    classification: { category: 'weee', summary: 'Un frigorifero abbandonato' },
    reporter: { display_name: 'Marta', avatar: 'fox' },
    is_hazardous: true,
  } as unknown as Report;

  it('espone solo id, categoria, stato, avatar e pericolo (niente testo libero)', () => {
    const [feature] = toCollection([base]).features;
    expect(feature?.geometry.coordinates).toEqual([9.7, 45.5]);
    expect(feature?.properties).toEqual({
      id: 'r1',
      category: 'weee',
      status: 'in_progress',
      avatar: 'fox',
      hazard: true,
    });
  });

  it('ripiega su unknown e seedling se mancano classificazione e reporter', () => {
    const bare = { ...base, classification: null, reporter: undefined } as unknown as Report;
    expect(toCollection([bare]).features[0]?.properties).toMatchObject({
      category: 'unknown',
      avatar: 'seedling',
    });
  });
});

describe('categoryColorExpression', () => {
  it('mappa ogni categoria al suo colore token e usa "unknown" come ripiego', () => {
    const expression = categoryColorExpression() as unknown as unknown[];
    expect(expression[0]).toBe('match');
    for (const [category, color] of Object.entries(wasteColors)) {
      if (category === 'unknown') continue;
      const index = expression.indexOf(category);
      expect(index).toBeGreaterThan(0);
      expect(expression[index + 1]).toBe(color);
    }
    expect(expression[expression.length - 1]).toBe(wasteColors.unknown);
  });
});

describe('statusColor', () => {
  it('traduce lo stato in un colore token', () => {
    expect(statusColor('in_progress')).toBe('#b26a00');
    expect(statusColor('boh')).toBe(colors.outline);
  });
});

/**
 * Trova ogni `["zoom"]` che NON è l'input di un `interpolate`/`step` di primo livello:
 * MapLibre rifiuta lo stile ("zoom expression may only be used as input to a top-level step or
 * interpolate"). Controllo senza dipendenze, a complemento di validateStyleMin.
 */
function misplacedZoom(value: unknown, topLevel = true): string[] {
  if (!Array.isArray(value)) return [];
  const [op, ...args] = value as unknown[];
  if (op === 'zoom') return topLevel ? ['zoom fuori da interpolate/step'] : [];
  if (op === 'literal') return [];
  const zoomInput =
    (op === 'interpolate' || op === 'interpolate-hcl' || op === 'interpolate-lab') &&
    Array.isArray(args[1]) &&
    args[1][0] === 'zoom';
  const stepInput = op === 'step' && Array.isArray(args[0]) && args[0][0] === 'zoom';
  const problems: string[] = [];
  args.forEach((arg, index) => {
    const isZoomInput = (zoomInput && index === 1) || (stepInput && index === 0);
    // Lo zoom come input diretto dell'interpolate/step è lecito solo se questo è di primo livello.
    if (isZoomInput) {
      if (!topLevel) problems.push(`${String(op)} con zoom annidato`);
      return;
    }
    problems.push(...misplacedZoom(arg, false));
  });
  return problems;
}

describe('validità dello stile per MapLibre', () => {
  it('supera validateStyleMin della specifica MapLibre (nessun errore)', () => {
    const errors = validateStyleMin(style);
    expect(errors.map((e) => e.message)).toEqual([]);
  });

  it('usa ["zoom"] solo come input di un interpolate/step di primo livello', () => {
    const problems: string[] = [];
    for (const layer of style.layers) {
      const groups: Array<Record<string, unknown> | undefined> = [layer.paint, layer.layout];
      for (const group of groups) {
        for (const [property, value] of Object.entries(group ?? {})) {
          for (const problem of misplacedZoom(value)) {
            problems.push(`${layer.id}.${property}: ${problem}`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('il controllo di zoom annidato riconosce il caso che rompeva la mappa', () => {
    const nested = ['+', ['interpolate', ['linear'], ['zoom'], 12, 1, 18, 8], 1.6];
    expect(misplacedZoom(nested)).not.toEqual([]);
    const ok = ['interpolate', ['linear'], ['zoom'], 12, ['case', ['has', 'x'], 1, 2], 18, 8];
    expect(misplacedZoom(ok)).toEqual([]);
  });
});

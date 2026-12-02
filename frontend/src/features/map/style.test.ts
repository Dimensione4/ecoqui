import { describe, expect, it } from 'vitest';
import { DEFAULT_GLYPHS_URL, DEFAULT_ORTHO_TILES_URL, DEFAULT_PMTILES_URL } from '@/lib/config';
import { colors, wasteColors } from '@/lib/design/tokens';
import {
  BASE_GROUP,
  GROUP_KEY,
  LAYER,
  SOURCE,
  buildMapStyle,
  categoryColorExpression,
  statusColor,
} from './style';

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

  it('i layer di sfondo sono nel gruppo "base" (nascosto in satellite) e le rogge no', () => {
    const water = style.layers.find((l) => l.id === 'water');
    const waterways = style.layers.find((l) => l.id === 'waterways');
    expect(water?.metadata).toMatchObject({ [GROUP_KEY]: BASE_GROUP });
    expect(waterways?.metadata).toBeUndefined();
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

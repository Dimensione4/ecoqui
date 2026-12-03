import type {
  ExpressionSpecification,
  GeoJSONSourceSpecification,
  LayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import { ORTHO_ATTRIBUTION, OSM_ATTRIBUTION } from '@/lib/config';
import type { Report } from '@/lib/api/schemas';
import { brandColors, colors, statusColors, wasteColors } from '@/lib/design/tokens';
import {
  pinIconExpression,
  pinOpacityExpression,
  pinSizeExpression,
  pinSortKeyExpression,
} from './pins';

/**
 * Stile MapLibre scritto da noi, generato dai design token (src/lib/design/tokens.ts).
 *
 * Schema dei dati: Protomaps basemap v4 su OpenStreetMap (layer earth, landcover, landuse, water,
 * physical_line, buildings, roads, transit, boundaries, places, pois; proprietà `kind`, `kind_detail`, `name`).
 * I nomi dei layer e dei `kind` sono raccolti qui sotto, così si adattano in un punto solo
 * quando passeremo alle nostre tile (Planetiler, ADR 0002).
 */

export const SOURCE = {
  BASE: 'osm',
  ORTHO: 'ortho',
  REPORTS: 'reports',
} as const;

export const LAYER = {
  ORTHO: 'ortho-satellite',
  REPORTS_CLUSTER: 'reports-cluster',
  REPORTS_CLUSTER_COUNT: 'reports-cluster-count',
  REPORTS_POINT: 'reports-point',
  REPORTS_PIN: 'reports-pin',
} as const;

/**
 * I layer con questo metadato vengono nascosti in modalità satellite: sfondo e strade (linee).
 * Restano visibili etichette (vie, località, POI), rogge, confini e segnalazioni.
 */
export const BASE_GROUP = 'base';
export const GROUP_KEY = 'ecoqui:group';

/** Etichette che restano sopra il satellite, con colori propri (testo chiaro, alone scuro). */
export const LABEL_LAYER_IDS = ['roads-labels', 'places', 'poi-labels'] as const;
export const LABEL_PAINT = {
  standard: {
    'text-color': colors['on-surface'],
    'text-halo-color': colors['surface-container-lowest'],
  },
  satellite: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0, 0, 0, 0.75)' },
} as const;

const FONT_REGULAR = ['Noto Sans Regular'];
const FONT_MEDIUM = ['Noto Sans Medium'];

const KINDS = {
  parks: [
    'park',
    'garden',
    'nature_reserve',
    'national_park',
    'playground',
    'pitch',
    'village_green',
    'recreation_ground',
    'golf_course',
    'zoo',
  ],
  schools: ['school', 'kindergarten', 'college', 'university'],
  industrial: ['industrial', 'brownfield', 'railway', 'quarry'],
  // Rogge, fossi, canali e corsi d'acqua: sempre ben visibili.
  waterways: ['river', 'stream', 'canal', 'ditch', 'drain'],
  wideWaterways: ['river', 'canal'],
  ecologicalIslands: ['recycling', 'recycling_centre', 'waste_disposal'],
} as const;

export interface MapStyleOptions {
  pmtilesUrl: string;
  glyphsUrl: string;
  orthoTilesUrl: string;
  /** Zoom massimo reale delle tile satellite (oltre: sovracampionate). */
  orthoMaxZoom?: number;
  /** Attribuzione della sorgente satellite (HTML); default: Sentinel-2 cloudless. */
  orthoAttribution?: string;
}

const expr = (value: unknown) => value as ExpressionSpecification;
const kindIn = (...groups: Array<readonly string[]>) =>
  expr(['in', ['get', 'kind'], ['literal', groups.flat()]]);
const zoomStops = (...stops: Array<[number, number]>) =>
  expr(['interpolate', ['linear'], ['zoom'], ...stops.flat()]);
const nameExpr = expr(['coalesce', ['get', 'name:it'], ['get', 'name']]);

/** Espressione `match` che colora un punto in base alla categoria di rifiuto (token waste.*). */
export function categoryColorExpression(): ExpressionSpecification {
  const pairs = Object.entries(wasteColors)
    .filter(([key]) => key !== 'unknown')
    .flatMap(([key, color]) => [key, color]);
  return expr(['match', ['get', 'category'], ...pairs, wasteColors.unknown]);
}

export interface ReportFeatureProperties {
  id: string;
  category: string;
  status: string;
  /** Chiave dell'avatar di chi ha segnalato (mai testo libero dell'utente). */
  avatar: string;
  hazard: boolean;
}

export interface ReportFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: ReportFeatureProperties;
}

export interface ReportCollection {
  type: 'FeatureCollection';
  features: ReportFeature[];
}

/** Solo quanto serve a disegnare: nessun testo dell'utente nelle proprietà delle feature. */
export function toCollection(reports: readonly Report[]): ReportCollection {
  return {
    type: 'FeatureCollection',
    features: reports.map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.location.lon, r.location.lat] },
      properties: {
        id: r.id,
        category: r.classification?.category ?? 'unknown',
        status: r.status,
        avatar: r.reporter?.avatar ?? 'seedling',
        hazard: r.is_hazardous,
      },
    })),
  };
}

export const EMPTY_REPORTS: ReportCollection = { type: 'FeatureCollection', features: [] };

function baseLayers(): LayerSpecification[] {
  const base = { [GROUP_KEY]: BASE_GROUP };
  return [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': colors.background },
    },
    {
      id: 'earth',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'earth',
      metadata: base,
      paint: { 'fill-color': brandColors.canvas },
    },
    {
      id: 'landcover',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'landcover',
      metadata: base,
      paint: {
        'fill-color': expr([
          'match',
          ['get', 'kind'],
          'forest',
          colors['primary-fixed'],
          'scrub',
          colors['primary-fixed'],
          brandColors['mint-wash'],
        ]),
        'fill-opacity': expr(['match', ['get', 'kind'], ['forest', 'scrub'], 0.35, 0.8]),
      },
    },
    {
      id: 'landuse-parks',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'landuse',
      filter: kindIn(KINDS.parks),
      metadata: base,
      paint: { 'fill-color': colors['secondary-container'], 'fill-opacity': 0.45 },
    },
    {
      id: 'landuse-industrial',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'landuse',
      filter: kindIn(KINDS.industrial),
      metadata: base,
      paint: { 'fill-color': colors['surface-container-high'], 'fill-opacity': 0.8 },
    },
    {
      // Scuole evidenziate
      id: 'landuse-schools',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'landuse',
      filter: kindIn(KINDS.schools),
      metadata: base,
      paint: { 'fill-color': colors.tertiary, 'fill-opacity': 0.14 },
    },
    {
      id: 'landuse-schools-outline',
      type: 'line',
      source: SOURCE.BASE,
      'source-layer': 'landuse',
      filter: kindIn(KINDS.schools),
      minzoom: 13,
      paint: { 'line-color': colors.tertiary, 'line-width': 1.5, 'line-opacity': 0.7 },
    },
    {
      id: 'water',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'water',
      metadata: base,
      paint: { 'fill-color': brandColors.info, 'fill-opacity': 0.4 },
    },
    {
      id: 'buildings',
      type: 'fill',
      source: SOURCE.BASE,
      'source-layer': 'buildings',
      minzoom: 14,
      metadata: base,
      paint: {
        'fill-color': colors['surface-container-high'],
        'fill-outline-color': colors['outline-variant'],
      },
    },
  ];
}

function overlayLayers(): LayerSpecification[] {
  const road = (
    id: string,
    kinds: readonly string[],
    stops: ReadonlyArray<[number, number]>,
    minzoom = 0,
  ): LayerSpecification[] => [
    {
      id: `${id}-casing`,
      type: 'line',
      source: SOURCE.BASE,
      'source-layer': 'roads',
      filter: kindIn(kinds),
      minzoom,
      metadata: { [GROUP_KEY]: BASE_GROUP },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': colors['outline-variant'],
        // Il contorno è più largo di 1.6 px a ogni zoom. `zoom` può stare solo come input di un
        // interpolate/step di primo livello: niente ['+', <interpolate>, 1.6].
        'line-width': zoomStops(
          ...stops.map(([zoom, width]): [number, number] => [zoom, width + 1.6]),
        ),
      },
    },
    {
      id: id,
      type: 'line',
      source: SOURCE.BASE,
      'source-layer': 'roads',
      filter: kindIn(kinds),
      minzoom,
      metadata: { [GROUP_KEY]: BASE_GROUP },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': colors['surface-container-lowest'],
        'line-width': zoomStops(...stops),
      },
    },
  ];

  return [
    // Rogge e corsi d'acqua: linee piene, saturate, spesse già a zoom medi.
    {
      id: 'waterways',
      type: 'line',
      source: SOURCE.BASE,
      'source-layer': 'physical_line',
      filter: kindIn(KINDS.waterways),
      minzoom: 10,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': brandColors.info,
        'line-width': expr([
          'interpolate',
          ['linear'],
          ['zoom'],
          10,
          ['case', kindIn(KINDS.wideWaterways), 1.4, 0.9],
          14,
          ['case', kindIn(KINDS.wideWaterways), 4, 2.6],
          18,
          ['case', kindIn(KINDS.wideWaterways), 12, 8],
        ]),
      },
    },
    {
      id: 'boundaries',
      type: 'line',
      source: SOURCE.BASE,
      'source-layer': 'boundaries',
      paint: {
        'line-color': colors.outline,
        'line-width': 1,
        'line-dasharray': [3, 2],
        'line-opacity': 0.7,
      },
    },
    ...road(
      'roads-minor',
      ['minor_road', 'other'],
      [
        [12, 0.6],
        [14, 2],
        [18, 12],
      ],
      12,
    ),
    ...road(
      'roads-medium',
      ['medium_road'],
      [
        [10, 0.8],
        [14, 3],
        [18, 16],
      ],
      10,
    ),
    ...road(
      'roads-major',
      ['major_road', 'highway'],
      [
        [6, 0.6],
        [14, 4.5],
        [18, 20],
      ],
    ),
    {
      // Sentieri e carrarecce di campagna
      id: 'roads-paths',
      type: 'line',
      source: SOURCE.BASE,
      'source-layer': 'roads',
      filter: kindIn(['path']),
      minzoom: 13,
      metadata: { [GROUP_KEY]: BASE_GROUP },
      paint: {
        'line-color': colors['surface-tint'],
        'line-width': zoomStops([13, 1], [18, 3]),
        'line-dasharray': [2, 1.5],
      },
    },
    {
      id: 'roads-labels',
      type: 'symbol',
      source: SOURCE.BASE,
      'source-layer': 'roads',
      filter: kindIn(['minor_road', 'medium_road', 'major_road', 'highway']),
      minzoom: 15,
      layout: {
        'symbol-placement': 'line',
        'text-field': nameExpr,
        'text-font': FONT_REGULAR,
        'text-size': 12,
      },
      paint: {
        'text-color': colors['on-surface-variant'],
        'text-halo-color': colors['surface-container-lowest'],
        'text-halo-width': 1.5,
      },
    },
    {
      id: 'places',
      type: 'symbol',
      source: SOURCE.BASE,
      'source-layer': 'places',
      layout: {
        'text-field': nameExpr,
        'text-font': FONT_MEDIUM,
        'text-size': zoomStops([8, 12], [14, 16], [18, 18]),
        'text-max-width': 8,
      },
      paint: {
        'text-color': colors['on-surface'],
        'text-halo-color': colors['surface-container-lowest'],
        'text-halo-width': 2,
      },
    },
    // Scuole e isole ecologiche (POI evidenziati)
    {
      id: 'poi-schools',
      type: 'circle',
      source: SOURCE.BASE,
      'source-layer': 'pois',
      filter: kindIn(KINDS.schools),
      minzoom: 13,
      paint: {
        'circle-radius': zoomStops([13, 5], [18, 9]),
        'circle-color': colors['tertiary-container'],
        'circle-stroke-color': colors['surface-container-lowest'],
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'poi-ecological-islands',
      type: 'circle',
      source: SOURCE.BASE,
      'source-layer': 'pois',
      filter: kindIn(KINDS.ecologicalIslands),
      minzoom: 13,
      paint: {
        'circle-radius': zoomStops([13, 6], [18, 10]),
        'circle-color': colors.secondary,
        'circle-stroke-color': colors['surface-container-lowest'],
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'poi-labels',
      type: 'symbol',
      source: SOURCE.BASE,
      'source-layer': 'pois',
      filter: kindIn(KINDS.schools, KINDS.ecologicalIslands),
      minzoom: 15,
      layout: {
        'text-field': nameExpr,
        'text-font': FONT_MEDIUM,
        'text-size': 12,
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-max-width': 8,
      },
      paint: {
        'text-color': colors['on-surface'],
        'text-halo-color': colors['surface-container-lowest'],
        'text-halo-width': 1.5,
      },
    },
  ];
}

function reportLayers(): LayerSpecification[] {
  return [
    {
      id: LAYER.REPORTS_CLUSTER,
      type: 'circle',
      source: SOURCE.REPORTS,
      filter: expr(['has', 'point_count']),
      paint: {
        'circle-color': colors['primary-container'],
        'circle-radius': expr(['step', ['get', 'point_count'], 18, 10, 22, 50, 26]),
        'circle-stroke-color': colors['surface-container-lowest'],
        'circle-stroke-width': 3,
      },
    },
    {
      id: LAYER.REPORTS_CLUSTER_COUNT,
      type: 'symbol',
      source: SOURCE.REPORTS,
      filter: expr(['has', 'point_count']),
      layout: {
        'text-field': expr(['get', 'point_count_abbreviated']),
        'text-font': FONT_MEDIUM,
        'text-size': 14,
      },
      paint: { 'text-color': colors['on-primary'] },
    },
    {
      id: LAYER.REPORTS_POINT,
      type: 'circle',
      source: SOURCE.REPORTS,
      filter: expr(['!', ['has', 'point_count']]),
      paint: {
        'circle-color': categoryColorExpression(),
        'circle-radius': zoomStops([10, 8], [16, 12]),
        'circle-stroke-color': colors['surface-container-lowest'],
        'circle-stroke-width': 3,
        // Le segnalazioni chiuse o respinte restano visibili ma attenuate.
        'circle-opacity': expr([
          'match',
          ['get', 'status'],
          ['closed', 'rejected', 'cleaned'],
          0.55,
          1,
        ]),
        'circle-stroke-opacity': 1,
      },
    },
    {
      // Segnaposto con l'avatar di chi ha segnalato. Parte nascosto: MapView lo attiva (e spegne il
      // cerchio qui sopra) solo se il canvas è disponibile, altrimenti restano i cerchi.
      id: LAYER.REPORTS_PIN,
      type: 'symbol',
      source: SOURCE.REPORTS,
      filter: expr(['!', ['has', 'point_count']]),
      layout: {
        visibility: 'none',
        'icon-image': pinIconExpression(),
        'icon-anchor': 'bottom',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': pinSizeExpression(null),
        'symbol-sort-key': pinSortKeyExpression(null),
      },
      paint: { 'icon-opacity': pinOpacityExpression() },
    },
  ];
}

export function buildMapStyle(options: MapStyleOptions): StyleSpecification {
  const base = baseLayers();
  const [background, ...baseRest] = base;
  const ortho: LayerSpecification = {
    id: LAYER.ORTHO,
    type: 'raster',
    source: SOURCE.ORTHO,
    layout: { visibility: 'none' },
    paint: { 'raster-opacity': 1 },
  };

  return {
    version: 8,
    name: 'Ecoqui',
    glyphs: options.glyphsUrl,
    sources: {
      [SOURCE.BASE]: {
        type: 'vector',
        url: `pmtiles://${options.pmtilesUrl}`,
        attribution: OSM_ATTRIBUTION,
      },
      [SOURCE.ORTHO]: {
        type: 'raster',
        tiles: [options.orthoTilesUrl],
        tileSize: 256,
        maxzoom: options.orthoMaxZoom ?? 14,
        attribution: options.orthoAttribution ?? ORTHO_ATTRIBUTION,
      },
      [SOURCE.REPORTS]: {
        type: 'geojson',
        data: EMPTY_REPORTS as unknown as GeoJSONSourceSpecification['data'],
        cluster: true,
        clusterRadius: 48,
        clusterMaxZoom: 15,
      },
    },
    layers: [
      ...(background ? [background] : []),
      ortho,
      ...baseRest,
      ...overlayLayers(),
      ...reportLayers(),
    ],
  };
}

/** Colore di stato (token status.*), per i pallini nelle liste. */
export function statusColor(status: string): string {
  return (statusColors as Record<string, string>)[status.replace('_', '-')] ?? colors.outline;
}

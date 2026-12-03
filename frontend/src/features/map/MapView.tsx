'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AttributionControl,
  GeolocateControl,
  Map as MapLibreMap,
  NavigationControl,
  addProtocol,
  removeProtocol,
  type GeoJSONSource,
} from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import type { Point, Report } from '@/lib/api/schemas';
import { absoluteTilesUrl, MAP_DEFAULTS, MAP_MAX_ZOOM, publicConfig } from '@/lib/config';
import { cn } from '@/lib/cn';
import {
  BASE_GROUP,
  GROUP_KEY,
  LABEL_LAYER_IDS,
  LABEL_PAINT,
  LAYER,
  SOURCE,
  buildMapStyle,
  toCollection,
} from './style';
import { installPinImages, supportsPinImages } from './pin-images';
import { pinSizeExpression, pinSortKeyExpression } from './pins';

export interface MapViewProps {
  reports: readonly Report[];
  /** Centro e zoom iniziali (la mappa poi è dell'utente: non vengono riapplicati). */
  initialCenter?: Point;
  initialZoom?: number;
  onSelectReport?: (id: string) => void;
  /** Segnalazione scelta: il suo pin è un po' più grande e sta sopra gli altri. */
  selectedId?: string | null;
  onMoveEnd?: (center: Point) => void;
  /** Parte in modalità satellite (es. per posizionare il segnaposto al metro). */
  initialSatellite?: boolean;
  /** Modalità "scegli posizione": segnaposto fisso al centro, l'utente sposta la mappa. */
  pickMode?: boolean;
  /** Distanza dal bordo basso lasciata libera dai controlli e dall'attribuzione (es. sotto un pannello). */
  bottomInset?: string;
  className?: string;
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export { toCollection };

function applySatellite(map: MapLibreMap, satellite: boolean) {
  map.setLayoutProperty(LAYER.ORTHO, 'visibility', satellite ? 'visible' : 'none');
  for (const layer of map.getStyle().layers) {
    const group = (layer.metadata as Record<string, unknown> | undefined)?.[GROUP_KEY];
    if (group === BASE_GROUP) {
      map.setLayoutProperty(layer.id, 'visibility', satellite ? 'none' : 'visible');
    }
  }
  // Etichette (vie, località, POI) sempre visibili: sul satellite testo chiaro con alone scuro.
  const paint = satellite ? LABEL_PAINT.satellite : LABEL_PAINT.standard;
  for (const id of LABEL_LAYER_IDS) {
    if (!map.getLayer(id)) continue;
    map.setPaintProperty(id, 'text-color', paint['text-color']);
    map.setPaintProperty(id, 'text-halo-color', paint['text-halo-color']);
  }
}

export function MapView({
  reports,
  initialCenter = MAP_DEFAULTS.center,
  initialZoom = MAP_DEFAULTS.zoom,
  onSelectReport,
  selectedId = null,
  onMoveEnd,
  initialSatellite = false,
  pickMode = false,
  bottomInset = '0px',
  className,
}: MapViewProps) {
  const t = useTranslations('map');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const onSelectRef = useRef(onSelectReport);
  const onMoveEndRef = useRef(onMoveEnd);
  const initialRef = useRef({ center: initialCenter, zoom: initialZoom });
  const [webglOk] = useState(supportsWebGL);
  const [ready, setReady] = useState(false);
  const [satellite, setSatellite] = useState(initialSatellite);

  // I callback possono cambiare a ogni render: la mappa legge sempre l'ultimo.
  useEffect(() => {
    onSelectRef.current = onSelectReport;
    onMoveEndRef.current = onMoveEnd;
  });

  // Creazione della mappa: una volta sola.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !webglOk) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const protocol = new Protocol();
    addProtocol('pmtiles', protocol.tile);

    const map = new MapLibreMap({
      container,
      style: buildMapStyle({
        pmtilesUrl: absoluteTilesUrl(publicConfig.pmtilesUrl, window.location.origin),
        glyphsUrl: publicConfig.glyphsUrl,
        orthoTilesUrl: publicConfig.orthoTilesUrl,
        orthoMaxZoom: publicConfig.orthoMaxZoom,
        orthoAttribution: publicConfig.orthoAttribution,
      }),
      center: [initialRef.current.center.lon, initialRef.current.center.lat],
      zoom: initialRef.current.zoom,
      attributionControl: false,
      fadeDuration: reduceMotion ? 0 : 300,
      maxPitch: 0,
      maxZoom: MAP_MAX_ZOOM,
      // Gesti piena a un dito e pizzico a due dita sulla mappa, senza "cooperative gestures".
      cooperativeGestures: false,
      doubleClickZoom: true,
      touchZoomRotate: true,
      scrollZoom: true,
      dragPan: true,
      locale: {
        'AttributionControl.ToggleAttribution': t('controls.toggleAttribution'),
        'AttributionControl.MapFeedback': t('controls.mapFeedback'),
        'GeolocateControl.FindMyLocation': t('controls.findMyLocation'),
        'GeolocateControl.LocationNotAvailable': t('controls.locationNotAvailable'),
        'NavigationControl.ZoomIn': t('controls.zoomIn'),
        'NavigationControl.ZoomOut': t('controls.zoomOut'),
        'NavigationControl.ResetBearing': t('controls.resetBearing'),
      },
    });
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();

    // Attribuzione sempre visibile (non compatta): richiesta dalle licenze OSM / EOX.
    map.addControl(new AttributionControl({ compact: false }), 'bottom-right');
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    // Nel selettore di posizione il centro lo decide l'utente: niente pulsante "La mia posizione".
    if (!pickMode) {
      map.addControl(
        new GeolocateControl({
          positionOptions: { enableHighAccuracy: true },
          trackUserLocation: true,
          showUserLocation: true,
        }),
        'top-right',
      );
    }

    // Segnaposto con avatar se il canvas c'è; altrimenti restano i cerchi colorati.
    let removePins: (() => void) | undefined;
    map.on('load', () => {
      if (supportsPinImages()) {
        removePins = installPinImages(map);
        map.setLayoutProperty(LAYER.REPORTS_PIN, 'visibility', 'visible');
        map.setLayoutProperty(LAYER.REPORTS_POINT, 'visibility', 'none');
      }
      setReady(true);
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      onMoveEndRef.current?.({ lat: c.lat, lon: c.lng });
    });

    for (const layer of [LAYER.REPORTS_POINT, LAYER.REPORTS_PIN]) {
      map.on('click', layer, (event) => {
        const id = event.features?.[0]?.properties?.id;
        if (typeof id === 'string') onSelectRef.current?.(id);
      });
    }

    map.on('click', LAYER.REPORTS_CLUSTER, async (event) => {
      const feature = event.features?.[0];
      const clusterId = feature?.properties?.cluster_id;
      const source = map.getSource(SOURCE.REPORTS) as GeoJSONSource | undefined;
      if (!feature || typeof clusterId !== 'number' || !source || feature.geometry.type !== 'Point')
        return;
      const zoom = await source.getClusterExpansionZoom(clusterId);
      const [lon, lat] = feature.geometry.coordinates;
      if (lon === undefined || lat === undefined) return;
      map.easeTo({ center: [lon, lat], zoom, duration: reduceMotion ? 0 : 400 });
    });

    for (const layer of [LAYER.REPORTS_POINT, LAYER.REPORTS_PIN, LAYER.REPORTS_CLUSTER]) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
    }

    return () => {
      removePins?.();
      map.remove();
      mapRef.current = null;
      removeProtocol('pmtiles');
    };
    // `t` cambia solo con la lingua, che richiede comunque un ricaricamento della pagina.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglOk]);

  // Dati delle segnalazioni.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource(SOURCE.REPORTS) as GeoJSONSource | undefined;
    source?.setData(toCollection(reports) as unknown as Parameters<GeoJSONSource['setData']>[0]);
  }, [reports, ready]);

  // Pin selezionato: più grande e sopra gli altri.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setLayoutProperty(LAYER.REPORTS_PIN, 'icon-size', pinSizeExpression(selectedId));
    map.setLayoutProperty(LAYER.REPORTS_PIN, 'symbol-sort-key', pinSortKeyExpression(selectedId));
  }, [selectedId, ready]);

  // Satellite sì/no.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    applySatellite(map, satellite);
  }, [satellite, ready]);

  if (!webglOk) {
    return (
      <div
        role="alert"
        className={cn('flex h-full items-center justify-center p-6 text-center', className)}
      >
        <p className="type-body-lg text-on-surface">{t('loadError')}</p>
      </div>
    );
  }

  return (
    <div
      // touch-none: il pizzico e il trascinamento (anche iniziati su un controllo sopra la mappa)
      // li gestisce la mappa, non il browser (che altrimenti ingrandisce o scorre la pagina).
      className={cn('relative h-full min-h-[20rem] w-full touch-none overflow-hidden', className)}
      style={{ '--map-bottom-inset': bottomInset } as CSSProperties}
    >
      <div
        ref={containerRef}
        role="region"
        aria-label={t('regionLabel')}
        // maplibre-gl.css impone `position: relative` a .maplibregl-map: senza `!` il
        // contenitore perde `absolute inset-0`, collassa a 0 px e la mappa sparisce.
        className="absolute! inset-0 h-full w-full"
      />

      <fieldset className="glass-2 absolute top-3 left-3 z-10 flex gap-1 rounded-full p-1">
        <legend className="sr-only">{t('layerGroup')}</legend>
        <Chip
          variant="segment"
          name="map-layer"
          value="map"
          icon="map"
          label={t('standardMap')}
          checked={!satellite}
          onChange={() => setSatellite(false)}
        />
        <Chip
          variant="segment"
          name="map-layer"
          value="satellite"
          icon="satellite_alt"
          label={t('satellite')}
          checked={satellite}
          onChange={() => setSatellite(true)}
        />
      </fieldset>

      {pickMode ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <Icon
            name="location_on"
            size="3.5rem"
            title={t('pick.pinLabel')}
            className="-translate-y-7 text-error drop-shadow-md"
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Configurazione pubblica (variabili NEXT_PUBLIC_*): finisce nel bundle del browser, niente segreti.
 * Gli accessi a process.env.NEXT_PUBLIC_* devono restare letterali, altrimenti Next non li inline.
 */

export const DEFAULT_PMTILES_URL = 'https://demo-bucket.protomaps.com/v4.pmtiles';
export const DEFAULT_GLYPHS_URL =
  'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf';
/** Sentinel-2 cloudless di EOX (CC BY 4.0). WMTS in EPSG:3857, ordine {z}/{y}/{x}. */
export const DEFAULT_ORTHO_TILES_URL =
  'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg';

export const OSM_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';
export const ORTHO_ATTRIBUTION =
  '<a href="https://s2maps.eu" target="_blank" rel="noopener noreferrer">Sentinel-2 cloudless – s2maps.eu</a> by <a href="https://eox.at" target="_blank" rel="noopener noreferrer">EOX IT Services GmbH</a>, contains modified Copernicus Sentinel data';

/** Bariano (BG), primo pilota. */
export const MAP_DEFAULTS = {
  center: { lat: 45.5126, lon: 9.6366 },
  zoom: 14,
} as const;

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

export const publicConfig = {
  siteUrl: stripTrailingSlash(clean(process.env.NEXT_PUBLIC_SITE_URL) ?? 'http://localhost:3000'),
  apiUrl: stripTrailingSlash(clean(process.env.NEXT_PUBLIC_API_URL) ?? 'http://localhost:8000'),
  mediaUrl: clean(process.env.NEXT_PUBLIC_MEDIA_URL),
  pmtilesUrl: clean(process.env.NEXT_PUBLIC_PMTILES_URL) ?? DEFAULT_PMTILES_URL,
  glyphsUrl: clean(process.env.NEXT_PUBLIC_GLYPHS_URL) ?? DEFAULT_GLYPHS_URL,
  orthoTilesUrl: clean(process.env.NEXT_PUBLIC_ORTHO_TILES_URL) ?? DEFAULT_ORTHO_TILES_URL,
  enableLanguageSwitch: process.env.NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH === 'true',
  contactEmail: clean(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
};

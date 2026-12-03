/**
 * Configurazione pubblica (variabili NEXT_PUBLIC_*): finisce nel bundle del browser, niente segreti.
 * Gli accessi a process.env.NEXT_PUBLIC_* devono restare letterali, altrimenti Next non li inline.
 */

import { resolveOidcConfig } from './auth/oidc-config';

/**
 * Mappa base nostra: estratto OpenStreetMap (Protomaps) servito dallo stesso dominio.
 * Si genera con `pnpm tiles` (scripts/fetch-tiles.sh); in CI viene creato prima della build.
 */
export const DEFAULT_PMTILES_URL = '/tiles/ecoqui.pmtiles';

/** PMTiles vuole un URL assoluto: i percorsi relativi vengono risolti sull'origine della pagina. */
export function absoluteTilesUrl(url: string, origin: string): string {
  return url.startsWith('/') ? new URL(url, origin).toString() : url;
}
export const DEFAULT_GLYPHS_URL =
  'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf';
/** Sentinel-2 cloudless di EOX (CC BY 4.0). WMTS in EPSG:3857, ordine {z}/{y}/{x}. */
export const DEFAULT_ORTHO_TILES_URL =
  'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg';

/**
 * Esri World Imagery (risoluzione sub-metrica sull'Italia) via ArcGIS Location Platform.
 * La chiave è pubblica nel browser: si limita per referrer dal portale ArcGIS.
 */
export const ARCGIS_IMAGERY_URL =
  'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
export const ARCGIS_ATTRIBUTION =
  'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> | Esri, Maxar, Earthstar Geographics, and the GIS User Community';

export const OSM_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';
export const ORTHO_ATTRIBUTION =
  '<a href="https://s2maps.eu" target="_blank" rel="noopener noreferrer">Sentinel-2 cloudless – s2maps.eu</a> by <a href="https://eox.at" target="_blank" rel="noopener noreferrer">EOX IT Services GmbH</a>, contains modified Copernicus Sentinel data';

/** Bariano (BG), primo pilota: centro del paese. */
export const MAP_DEFAULTS = {
  center: { lat: 45.517, lon: 9.7 },
  zoom: 14,
} as const;

/** Zoom massimo della mappa: permette di avvicinarsi per posizionare il segnaposto al metro. */
export const MAP_MAX_ZOOM = 20;

export interface OrthoSource {
  tilesUrl: string;
  /** Zoom massimo reale delle tile (oltre: sovracampionate). */
  maxZoom: number;
  attribution: string;
  provider: 'custom' | 'esri' | 'sentinel';
}

/**
 * Sceglie la sorgente satellite. Precedenza: URL esplicito (NEXT_PUBLIC_ORTHO_TILES_URL),
 * poi Esri World Imagery se c'è la chiave ArcGIS, altrimenti Sentinel-2 cloudless (10 m/pixel).
 */
export function resolveOrthoSource(
  explicitUrl: string | undefined,
  arcgisApiKey: string | undefined,
): OrthoSource {
  const explicit = clean(explicitUrl);
  if (explicit) {
    return { tilesUrl: explicit, maxZoom: 14, attribution: ORTHO_ATTRIBUTION, provider: 'custom' };
  }
  const key = clean(arcgisApiKey);
  if (key) {
    return {
      tilesUrl: `${ARCGIS_IMAGERY_URL}?token=${encodeURIComponent(key)}`,
      maxZoom: 19,
      attribution: ARCGIS_ATTRIBUTION,
      provider: 'esri',
    };
  }
  return {
    tilesUrl: DEFAULT_ORTHO_TILES_URL,
    maxZoom: 14,
    attribution: ORTHO_ATTRIBUTION,
    provider: 'sentinel',
  };
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/** Valori di sviluppo: usati solo fuori produzione. */
export const DEV_API_URL = 'http://localhost:8000';
export const DEV_SITE_URL = 'http://localhost:3000';

export interface RawPublicEnv {
  NEXT_PUBLIC_SITE_URL: string | undefined;
  NEXT_PUBLIC_API_URL: string | undefined;
  NEXT_PUBLIC_MEDIA_URL: string | undefined;
  NEXT_PUBLIC_PMTILES_URL: string | undefined;
  NEXT_PUBLIC_GLYPHS_URL: string | undefined;
  NEXT_PUBLIC_ORTHO_TILES_URL: string | undefined;
  NEXT_PUBLIC_ARCGIS_API_KEY: string | undefined;
  NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH: string | undefined;
  NEXT_PUBLIC_CONTACT_EMAIL: string | undefined;
  NEXT_PUBLIC_OIDC_ISSUER: string | undefined;
  NEXT_PUBLIC_OIDC_CLIENT_ID: string | undefined;
  NEXT_PUBLIC_OIDC_SCOPE: string | undefined;
  NEXT_PUBLIC_OIDC_AUDIENCE: string | undefined;
  NEXT_PUBLIC_OIDC_PROJECT_ID: string | undefined;
}

/**
 * In produzione l'URL dell'API e quello del sito sono obbligatori: un default su localhost
 * finirebbe in silenzio nel bundle (chiamate al backend sbagliato, canonical e sitemap errati).
 * Meglio far fallire la build con un messaggio chiaro.
 */
export function resolvePublicConfig(env: RawPublicEnv, nodeEnv: string | undefined) {
  const production = nodeEnv === 'production';
  const required = (name: 'NEXT_PUBLIC_API_URL' | 'NEXT_PUBLIC_SITE_URL', fallback: string) => {
    const value = clean(env[name]);
    if (value) return stripTrailingSlash(value);
    if (production) {
      throw new Error(
        `${name} non è impostata: in produzione è obbligatoria (nessun default su localhost). ` +
          'Impostala prima di `pnpm build`, per esempio nel workflow di CI o su Coolify.',
      );
    }
    return fallback;
  };
  const siteUrl = required('NEXT_PUBLIC_SITE_URL', DEV_SITE_URL);
  const apiUrl = required('NEXT_PUBLIC_API_URL', DEV_API_URL);
  const oidc = resolveOidcConfig(
    {
      issuer: env.NEXT_PUBLIC_OIDC_ISSUER,
      clientId: env.NEXT_PUBLIC_OIDC_CLIENT_ID,
      scope: env.NEXT_PUBLIC_OIDC_SCOPE,
      audience: env.NEXT_PUBLIC_OIDC_AUDIENCE,
      projectId: env.NEXT_PUBLIC_OIDC_PROJECT_ID,
    },
    siteUrl,
  );
  const ortho = resolveOrthoSource(env.NEXT_PUBLIC_ORTHO_TILES_URL, env.NEXT_PUBLIC_ARCGIS_API_KEY);
  return {
    siteUrl,
    apiUrl,
    /** null = login non configurato (variabili OIDC mancanti): niente crash, pulsante disattivato. */
    oidc,
    mediaUrl: clean(env.NEXT_PUBLIC_MEDIA_URL),
    pmtilesUrl: clean(env.NEXT_PUBLIC_PMTILES_URL) ?? DEFAULT_PMTILES_URL,
    glyphsUrl: clean(env.NEXT_PUBLIC_GLYPHS_URL) ?? DEFAULT_GLYPHS_URL,
    orthoTilesUrl: ortho.tilesUrl,
    orthoMaxZoom: ortho.maxZoom,
    orthoAttribution: ortho.attribution,
    /** 'sentinel' = solo 10 m/pixel: inutile per posizionare al metro. */
    orthoProvider: ortho.provider,
    enableLanguageSwitch: env.NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH === 'true',
    contactEmail: clean(env.NEXT_PUBLIC_CONTACT_EMAIL),
  };
}

// Gli accessi a process.env.NEXT_PUBLIC_* restano letterali, altrimenti Next non li inline.
export const publicConfig = resolvePublicConfig(
  {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_MEDIA_URL: process.env.NEXT_PUBLIC_MEDIA_URL,
    NEXT_PUBLIC_PMTILES_URL: process.env.NEXT_PUBLIC_PMTILES_URL,
    NEXT_PUBLIC_GLYPHS_URL: process.env.NEXT_PUBLIC_GLYPHS_URL,
    NEXT_PUBLIC_ORTHO_TILES_URL: process.env.NEXT_PUBLIC_ORTHO_TILES_URL,
    NEXT_PUBLIC_ARCGIS_API_KEY: process.env.NEXT_PUBLIC_ARCGIS_API_KEY,
    NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH: process.env.NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH,
    NEXT_PUBLIC_CONTACT_EMAIL: process.env.NEXT_PUBLIC_CONTACT_EMAIL,
    NEXT_PUBLIC_OIDC_ISSUER: process.env.NEXT_PUBLIC_OIDC_ISSUER,
    NEXT_PUBLIC_OIDC_CLIENT_ID: process.env.NEXT_PUBLIC_OIDC_CLIENT_ID,
    NEXT_PUBLIC_OIDC_SCOPE: process.env.NEXT_PUBLIC_OIDC_SCOPE,
    NEXT_PUBLIC_OIDC_AUDIENCE: process.env.NEXT_PUBLIC_OIDC_AUDIENCE,
    NEXT_PUBLIC_OIDC_PROJECT_ID: process.env.NEXT_PUBLIC_OIDC_PROJECT_ID,
  },
  process.env.NODE_ENV,
);

/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
import {
  CacheFirst,
  CacheableResponsePlugin,
  NetworkOnly,
  ExpirationPlugin,
  Serwist,
  type PrecacheEntry,
  type RuntimeCaching,
  type SerwistGlobalConfig,
} from 'serwist';
import { apiOrigin, isApiRequest } from '../lib/sw/api-request';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;
// Next sostituisce `process.env.NEXT_PUBLIC_*` alla build; il worker non ha i tipi di Node.
declare const process: { env: Record<string, string | undefined> };

const API_ORIGIN = apiOrigin(process.env.NEXT_PUBLIC_API_URL);

/**
 * Tile raster (satellite, futuri tile vettoriali /z/x/y): cache-first con scadenza.
 * Nota: i PMTiles sono richieste HTTP Range (206) e la Cache API non le memorizza;
 * l'offline delle tile vettoriali arriverà con le tile servite per z/x/y (vedi README).
 */
const tileCache: RuntimeCaching = {
  matcher: ({ url }) => /\/\d{1,2}\/\d+\/\d+\.(?:png|jpe?g|webp|pbf|mvt)$/i.test(url.pathname),
  handler: new CacheFirst({
    cacheName: 'ecoqui-map-tiles',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({
        maxEntries: 600,
        maxAgeSeconds: 60 * 60 * 24 * 30,
        maxAgeFrom: 'last-used',
      }),
    ],
  }),
};

/**
 * Le risposte dell'API (dati personali, segnalazioni, foto del dopo) non devono mai finire in
 * Cache Storage: solo rete. Va PRIMA di `defaultCache`, che altrimenti metterebbe in cache le GET
 * same-origin. La logica è in api-request.ts (testabile fuori dal service worker).
 */
const apiNetworkOnly: RuntimeCaching = {
  matcher: ({ request, url }) => isApiRequest(request, url, API_ORIGIN),
  handler: new NetworkOnly(),
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [apiNetworkOnly, tileCache, ...defaultCache],
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher: ({ request }) => request.destination === 'document',
      },
    ],
  },
});

serwist.addEventListeners();

/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker';
import {
  CacheFirst,
  CacheableResponsePlugin,
  ExpirationPlugin,
  Serwist,
  type PrecacheEntry,
  type RuntimeCaching,
  type SerwistGlobalConfig,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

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

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [tileCache, ...defaultCache],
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

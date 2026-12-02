import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import withSerwistInit from '@serwist/next';
import createNextIntlPlugin from 'next-intl/plugin';
import { randomUUID } from 'node:crypto';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

function remotePatternFor(rawUrl: string | undefined, pathname: string) {
  if (!rawUrl) return [];
  try {
    const { protocol, hostname, port } = new URL(rawUrl);
    return [
      {
        protocol: protocol.replace(':', '') as 'http' | 'https',
        hostname,
        port,
        pathname,
      },
    ];
  } catch {
    return [];
  }
}

const securityHeaders = [
  // La CSP (con nonce) è impostata per richiesta in src/proxy.ts.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

/**
 * `NEXT_OUTPUT=standalone` (impostato dal Dockerfile) produce `.next/standalone/server.js`, l'unico
 * file da eseguire in produzione. Resta spento di default perché `next start` (usato da Playwright
 * in CI) non è pensato per l'output standalone.
 */
const standalone = process.env.NEXT_OUTPUT === 'standalone';

const config: NextConfig = {
  reactStrictMode: true,
  ...(standalone
    ? {
        output: 'standalone' as const,
        // La radice del tracciamento è la cartella del frontend (nessun workspace sopra).
        outputFileTracingRoot: process.cwd(),
      }
    : {}),
  poweredByHeader: false,
  images: {
    // Solo l'API e lo storage media configurati: niente host arbitrari.
    remotePatterns: [
      ...remotePatternFor(process.env.NEXT_PUBLIC_API_URL, '/v1/**'),
      ...remotePatternFor(process.env.NEXT_PUBLIC_MEDIA_URL, '/**'),
    ],
  },
  async headers() {
    return [
      { source: '/(.*)', headers: securityHeaders },
      {
        // La mappa base (PMTiles) cambia di rado: cache lunga, con rivalidazione in background.
        source: '/tiles/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      {
        // Il service worker non deve restare in cache del browser/CDN.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

/**
 * Serwist (@serwist/next) è un plugin webpack: lo attiviamo solo nella build di produzione
 * (`next build --webpack`). In sviluppo resta Turbopack, senza service worker.
 */
export default function nextConfig(phase: string): NextConfig {
  const withIntl = withNextIntl(config);
  if (phase !== PHASE_PRODUCTION_BUILD) return withIntl;

  const withSerwist = withSerwistInit({
    swSrc: 'src/sw/sw.ts',
    swDest: 'public/sw.js',
    additionalPrecacheEntries: [{ url: '/offline', revision: randomUUID() }],
    reloadOnOnline: true,
  });
  return withSerwist(withIntl);
}

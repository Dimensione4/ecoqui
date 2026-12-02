import { NextResponse, type NextRequest } from 'next/server';
import { publicConfig } from '@/lib/config';
import { resolveLocaleRoute } from '@/lib/i18n/resolve-route';
import { buildCsp } from '@/lib/security/csp';

/**
 * Next 16: `proxy.ts` sostituisce `middleware.ts`.
 * Fa due cose per ogni richiesta di pagina:
 *  1. gestisce il prefisso di lingua (it su "/", en su "/en");
 *  2. genera il nonce e imposta la Content-Security-Policy (richiesta + risposta), così Next
 *     applica il nonce agli script del framework.
 */
export function proxy(request: NextRequest) {
  const route = resolveLocaleRoute(request.nextUrl.pathname);

  if (route.kind === 'redirect') {
    const url = request.nextUrl.clone();
    url.pathname = route.pathname;
    return NextResponse.redirect(url, 308);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV !== 'production',
    apiUrl: publicConfig.apiUrl,
    mediaUrl: publicConfig.mediaUrl,
    pmtilesUrl: publicConfig.pmtilesUrl,
    glyphsUrl: publicConfig.glyphsUrl,
    orthoTilesUrl: publicConfig.orthoTilesUrl,
    oidcIssuer: publicConfig.oidc?.authority,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);
  requestHeaders.set('x-next-intl-locale', route.locale);

  let response: NextResponse;
  if (route.kind === 'rewrite') {
    const url = request.nextUrl.clone();
    url.pathname = route.pathname;
    response = NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } });
  }
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  // Tutte le pagine; esclusi asset statici, file con estensione (manifest, sitemap, sw.js…) e immagini OG.
  matcher: ['/((?!api|_next|_vercel|.*\\..*|opengraph-image|twitter-image).*)'],
};

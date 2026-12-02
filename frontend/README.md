# Ecoqui, frontend

PWA installabile per segnalare rifiuti abbandonati, con classificazione AI, indicazioni di smaltimento e organizzazione delle pulizie con volontari e Comune. Primo pilota: Bariano (BG).

Stack: Next.js 16 (App Router, React 19, Turbopack in sviluppo), TypeScript strict, Tailwind v4 (CSS-first), next-intl, MapLibre GL + PMTiles, Serwist, Zod, Vitest + Testing Library, Playwright.

## Avvio

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Richiede Node 20+ e pnpm 10 (vedi `packageManager`). L'app e' su `http://localhost:3000`.

## Script

| Comando | Cosa fa |
| --- | --- |
| `pnpm dev` | Sviluppo con Turbopack (prima rigenera token e icone) |
| `pnpm build` | Build di produzione con `next build --webpack` (richiesto da Serwist) |
| `pnpm start` | Avvia la build |
| `pnpm lint` | ESLint (flat config) |
| `pnpm typecheck` | `tsc` per l'app e per il service worker (`tsconfig.sw.json`) |
| `pnpm test` | Vitest (unit e componenti) |
| `pnpm test:e2e` | Playwright (richiede `pnpm build` prima) |
| `pnpm format` / `format:check` | Prettier |
| `pnpm audit:prod` | Audit delle dipendenze di produzione |

## Mappa base

La mappa è **nostra**: un estratto di OpenStreetMap (build giornaliera Protomaps) per l'area del pilota, salvato in `public/tiles/ecoqui.pmtiles` e servito dallo stesso dominio dell'app. Niente chiavi, niente limiti di terzi, niente problemi di CORS.

```bash
# richiede il comando pmtiles: https://github.com/protomaps/go-pmtiles/releases
pnpm tiles                                        # Bariano e Comuni vicini
ECOQUI_TILES_BBOX=9.2,45.3,10.2,45.9 pnpm tiles   # area più ampia
```

Per servire un'area grande (regione, Italia) basta caricare il file su un CDN e impostare `NEXT_PUBLIC_PMTILES_URL`.

## Variabili d'ambiente

Sono elencate e commentate in `.env.example`. In produzione `NEXT_PUBLIC_API_URL` e `NEXT_PUBLIC_SITE_URL` sono obbligatorie: senza, la build fallisce con un errore chiaro (nessun default su localhost). Le principali: URL pubblico del sito, URL delle API del backend, URL del file PMTiles, `NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH` (default `false`: il selettore lingua e' disabilitato con tooltip "Presto disponibile").

## Struttura

```
src/
  app/            Route App Router (layout radice, [locale], manifest, sitemap, robots, OG)
  components/     ui/ (design system), shell/ (header, bottom nav)
  features/       map, report (wizard segnalazione), auth, i18n
  lib/            api (client Zod), seo, security (CSP), design (token generati), geo
  i18n/           routing, navigazione, richiesta next-intl
  sw/             Service worker Serwist
  proxy.ts        Locale + CSP con nonce (Next 16 sostituisce middleware)
messages/         it.json (default) e en.json
scripts/          Generatori di token, icone e logo
e2e/              Test Playwright
```

## Design token

La fonte e' `../design-tokens/tokens.json` (W3C DTCG). Non modificare a mano `src/styles/tokens.css` e `src/lib/design/tokens.ts`: si rigenerano con

```bash
pnpm tokens
```

Lo stesso script gira in automatico in `predev` e `prebuild`.

## Logo e icone

`pnpm brand` genera da una geometria unica il logo SVG, `src/app/icon.svg`, `apple-icon.png` e le icone PWA (192, 512, maskable) in `public/icons/`, con un encoder PNG in puro Node. `pnpm material-icons` rigenera `src/components/ui/icons.generated.ts` da `@material-symbols/svg-400` (`--from <cartella>`). Il file committato e' stato prodotto da Material Icons di base come ripiego: va rigenerato con Material Symbols quando le dipendenze sono installate.

## Note tecniche

- **CSP con nonce**: impostata in `src/proxy.ts`, quindi il layout radice e' dinamico (`await connection()`). Gli header statici di sicurezza stanno in `next.config.ts`.
- **Serwist**: e' un plugin webpack, applicato solo nella build di produzione (`next build --webpack`). In sviluppo il service worker non e' attivo.
- **Mappa**: stile MapLibre generato dai token (schema Protomaps v4), base PMTiles, centro Bariano (45.5126, 9.6366) zoom 14. L'attribuzione OSM e' sempre visibile.
- **Satellite**: di default EOX Sentinel-2. L'ortofoto AGEA via WMS e' una possibile alternativa da valutare (licenza e limiti d'uso da verificare).
- **Privacy**: le coordinate pubbliche sono arrotondate a 3 decimali (circa 100 m); le foto sono compresse lato client in WebP (max 2048 px), il che rimuove gli EXIF.
- **Autenticazione**: il client API manda `Authorization: Bearer` se c'e' un token (`getAccessToken`). Il token sta solo in memoria (`src/lib/auth/token-store.ts`, mai localStorage). Il provider OIDC non e' ancora scelto: l'interfaccia `AuthProvider` e' in `src/lib/auth/provider.ts`.
- **Service worker**: le richieste all'API (origine di `NEXT_PUBLIC_API_URL`, `/v1/*`, qualsiasi `Authorization`) sono `NetworkOnly` e non finiscono mai in Cache Storage; le tile della mappa si'.
- **Lingue**: italiano di default (`/`), inglese predisposto (`/en`).

# syntax=docker/dockerfile:1.7
#
# Immagine di produzione del frontend Ecoqui (Next.js, output standalone).
# Contesto di build: la cartella frontend/.
#
#   docker build -f frontend/Dockerfile \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://ecoqui.example \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.ecoqui.example \
#     frontend
#
# Le NEXT_PUBLIC_* finiscono nel bundle del browser: sono ARG di BUILD (non variabili di runtime)
# e non devono contenere segreti.

ARG NODE_VERSION=22

# ── tiles: mappa base (estratto OpenStreetMap, PMTiles) ─────────────────────
FROM node:${NODE_VERSION}-alpine AS tiles
ARG TARGETARCH
ARG GO_PMTILES_VERSION=1.31.2
# Ovest,sud,est,nord. Vuoto = default dello script (Bariano e Comuni vicini).
ARG ECOQUI_TILES_BBOX=""
ARG ECOQUI_TILES_MAXZOOM=""
# SHA-256 dei tarball della release v1.31.2 (go-pmtiles_<ver>_Linux_<arch>.tar.gz).
ARG GO_PMTILES_SHA256_X86_64=3ed7dbf4ec2e6dfe5e25b6f70d1ffc932729f93c86db353bf514dd71010a312f
ARG GO_PMTILES_SHA256_ARM64=f8bd47e7ea866863489cad588fbaf2f31f42e5821f7a03f009b3769f05801cb1
RUN apk add --no-cache bash curl ca-certificates \
 && case "${TARGETARCH:-amd64}" in \
      amd64) ARCH=x86_64; SHA="${GO_PMTILES_SHA256_X86_64}" ;; \
      arm64) ARCH=arm64;  SHA="${GO_PMTILES_SHA256_ARM64}" ;; \
      *) echo "Architettura non supportata: ${TARGETARCH}" >&2; exit 1 ;; \
    esac \
 && curl -fsSL -o /tmp/pmtiles.tgz \
      "https://github.com/protomaps/go-pmtiles/releases/download/v${GO_PMTILES_VERSION}/go-pmtiles_${GO_PMTILES_VERSION}_Linux_${ARCH}.tar.gz" \
 && echo "${SHA}  /tmp/pmtiles.tgz" | sha256sum -c - \
 && tar -xzf /tmp/pmtiles.tgz -C /usr/local/bin pmtiles \
 && rm /tmp/pmtiles.tgz \
 && pmtiles version
RUN corepack enable
WORKDIR /app
COPY package.json ./
COPY scripts/fetch-tiles.sh scripts/fetch-tiles.sh
# Gli ARG sono visibili allo script come variabili d'ambiente; se vuoti vale il default dello script.
RUN pnpm tiles

# ── deps: dipendenze con il lockfile ────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ── build ───────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS builder
RUN corepack enable
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone

# Obbligatorie in produzione: senza, la build fallisce con un messaggio chiaro.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API_URL
# Facoltative.
ARG NEXT_PUBLIC_MEDIA_URL
ARG NEXT_PUBLIC_PMTILES_URL=/tiles/ecoqui.pmtiles
ARG NEXT_PUBLIC_GLYPHS_URL
ARG NEXT_PUBLIC_ORTHO_TILES_URL
# Chiave pubblica ArcGIS (Esri World Imagery, satellite ad alta risoluzione): si limita per referrer.
ARG NEXT_PUBLIC_ARCGIS_API_KEY
ARG NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH=false
ARG NEXT_PUBLIC_CONTACT_EMAIL
# Accesso (Zitadel). Senza issuer e client id il pulsante "Accedi" resta disattivato.
ARG NEXT_PUBLIC_OIDC_ISSUER
ARG NEXT_PUBLIC_OIDC_CLIENT_ID
ARG NEXT_PUBLIC_OIDC_SCOPE
ARG NEXT_PUBLIC_OIDC_AUDIENCE
ARG NEXT_PUBLIC_OIDC_PROJECT_ID
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_MEDIA_URL=$NEXT_PUBLIC_MEDIA_URL \
    NEXT_PUBLIC_PMTILES_URL=$NEXT_PUBLIC_PMTILES_URL \
    NEXT_PUBLIC_GLYPHS_URL=$NEXT_PUBLIC_GLYPHS_URL \
    NEXT_PUBLIC_ORTHO_TILES_URL=$NEXT_PUBLIC_ORTHO_TILES_URL \
    NEXT_PUBLIC_ARCGIS_API_KEY=$NEXT_PUBLIC_ARCGIS_API_KEY \
    NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH=$NEXT_PUBLIC_ENABLE_LANGUAGE_SWITCH \
    NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL \
    NEXT_PUBLIC_OIDC_ISSUER=$NEXT_PUBLIC_OIDC_ISSUER \
    NEXT_PUBLIC_OIDC_CLIENT_ID=$NEXT_PUBLIC_OIDC_CLIENT_ID \
    NEXT_PUBLIC_OIDC_SCOPE=$NEXT_PUBLIC_OIDC_SCOPE \
    NEXT_PUBLIC_OIDC_AUDIENCE=$NEXT_PUBLIC_OIDC_AUDIENCE \
    NEXT_PUBLIC_OIDC_PROJECT_ID=$NEXT_PUBLIC_OIDC_PROJECT_ID

COPY --from=deps /app/node_modules ./node_modules
COPY . .
COPY --from=tiles /app/public/tiles ./public/tiles
# prebuild genera token e icone; poi `next build --webpack` (con Serwist) scrive public/sw.js.
RUN pnpm build

# ── runner: solo ciò che serve a runtime ────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Lo standalone contiene server.js e le sole node_modules usate; public/ e .next/static
# non ci sono dentro e vanno copiati accanto a server.js (public/ include sw.js, icone, tile).
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
# Cache runtime di Next (ottimizzazione immagini, ecc.): scrivibile dall'utente non root.
RUN mkdir -p .next/cache && chown node:node .next/cache

USER node
EXPOSE 3000
# Variabili di runtime opzionali: API_INTERNAL_URL (SSR verso l'API su rete interna).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]

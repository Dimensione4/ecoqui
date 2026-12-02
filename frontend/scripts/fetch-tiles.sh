#!/usr/bin/env bash
# Crea la mappa base di Ecoqui: un estratto OpenStreetMap (build giornaliera Protomaps)
# per l'area del pilota, salvato in public/tiles/ecoqui.pmtiles e servito dal nostro dominio.
# Richiede il comando `pmtiles` (https://github.com/protomaps/go-pmtiles).
#
#   pnpm tiles                         # Bariano e dintorni
#   ECOQUI_TILES_BBOX=9.2,45.3,10.2,45.9 pnpm tiles   # area più ampia
set -euo pipefail

BBOX="${ECOQUI_TILES_BBOX:-9.50,45.42,9.80,45.60}" # ovest,sud,est,nord: Bariano e Comuni vicini
MAXZOOM="${ECOQUI_TILES_MAXZOOM:-15}"
OUT="${1:-public/tiles/ecoqui.pmtiles}"

command -v pmtiles >/dev/null || { echo "Manca il comando 'pmtiles': vedi l'intestazione dello script." >&2; exit 1; }

BUILD="$(curl -fsSL https://build-metadata.protomaps.dev/builds.json | grep -oE '[0-9]{8}\.pmtiles' | sort | tail -1)"
[ -n "$BUILD" ] || { echo "Impossibile trovare l'ultima build Protomaps." >&2; exit 1; }

mkdir -p "$(dirname "$OUT")"
echo "Estraggo $BUILD (bbox $BBOX, zoom ≤ $MAXZOOM) → $OUT"
pmtiles extract "https://build.protomaps.com/$BUILD" "$OUT" --bbox="$BBOX" --maxzoom="$MAXZOOM"
ls -lh "$OUT"

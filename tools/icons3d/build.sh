#!/usr/bin/env bash
# Scarica le icone 3dicons (CC0) elencate in list.txt, crea il foglio di confronto e le WebP 96/192/384.
# Uso: build.sh <lista> <cartella-uscita>
set -euo pipefail
LIST="$1"; OUT="$2"
CDN="https://3dicons.sgp1.cdn.digitaloceanspaces.com/v1"
RAW="$OUT/raw"; mkdir -p "$RAW" "$OUT/webp"
while read -r name angle style; do
  [[ -z "${name:-}" || "$name" == \#* ]] && continue
  f="$RAW/${name}-${angle}-${style}.png"
  curl -fsSL --retry 3 -o "$f" "$CDN/${angle}/${style}/${name}-${angle}-${style}.png"
  # Controllo firma PNG
  [[ "$(head -c 8 "$f" | od -An -tx1 | tr -d ' \n')" == "89504e470d0a1a0a" ]] || { echo "PNG non valido: $f"; exit 1; }
  for px in 96 192 384; do
    convert "$f" -resize "${px}x${px}" -define webp:alpha-quality=100 -quality 88 "$OUT/webp/${name}-${angle}-${style}-${px}.webp"
  done
done < "$LIST"

# Fogli di confronto: una riga per icona, colonne = stile x angolo, su sfondo bianco e grigio chiaro
sheets="$OUT/sheets"; mkdir -p "$sheets"
for angle in dynamic front iso; do
  for bg in white "#eef1ee"; do
    tag=$([[ "$bg" == white ]] && echo white || echo grey)
    files=()
    while read -r name a style; do
      [[ "$a" == "$angle" ]] || continue
      files+=(-label "$name $style" "$RAW/${name}-${a}-${style}.png")
    done < "$LIST"
    [[ ${#files[@]} -gt 0 ]] || continue
    montage "${files[@]}" -background "$bg" -fill '#222' -pointsize 16 -geometry 200x200+8+8 -tile 6x "$sheets/sheet-${angle}-${tag}.png"
  done
done
# Foglio unico (solo premium+gradient, 3 angoli) per confronto rapido
files=()
while read -r name angle style; do
  [[ "$style" == premium || "$style" == gradient ]] || continue
  files+=(-label "$name $angle $style" "$RAW/${name}-${angle}-${style}.png")
done < "$LIST"
montage "${files[@]}" -background white -fill '#222' -pointsize 14 -geometry 160x160+6+6 -tile 6x "$sheets/sheet-premium-gradient.png"
rm -rf "$RAW"

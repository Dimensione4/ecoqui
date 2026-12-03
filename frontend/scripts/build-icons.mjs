#!/usr/bin/env node
/**
 * Genera il logo e le icone PWA a partire dalla geometria in scripts/lib/logo-geometry.mjs.
 * Node puro, zero dipendenze: i PNG sono rasterizzati e codificati qui (scripts/lib/png.mjs).
 *
 * Output (versionato, rigenerabile in modo deterministico):
 *   public/brand/logo.svg, public/brand/logo-mark.svg (piatti, per le dimensioni piccole),
 *   public/brand/logo-3d.svg, public/brand/logo-mark-3d.svg (3D, per gli usi grandi),
 *   public/brand/logo-mark-3d-header.svg (3D semplificato, nitido a 32-40 px: intestazione),
 *   src/app/icon.svg (favicon: 3D semplificato, leggibile a 16/32 px),
 *   src/app/apple-icon.png, public/icons/icon-192.png, icon-512.png, maskable-512.png
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logoSvg, markSvg } from './lib/logo-geometry.mjs';
import { logoSvg3d, markSvg3d, renderMark3d } from './lib/logo-3d.mjs';
import { encodePng } from './lib/png.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PNGS = [
  // Le icone PWA usano il simbolo 3D.
  // purpose "any": simbolo grande su bianco
  { file: 'public/icons/icon-192.png', size: 192, heightFraction: 0.82 },
  { file: 'public/icons/icon-512.png', size: 512, heightFraction: 0.82 },
  // purpose "maskable": il simbolo sta dentro la safe zone (cerchio al 80% della tela)
  { file: 'public/icons/maskable-512.png', size: 512, heightFraction: 0.56 },
  // iOS arrotonda da solo gli angoli: tela piena
  { file: 'src/app/apple-icon.png', size: 180, heightFraction: 0.74 },
];

function write(rel, data) {
  const abs = resolve(ROOT, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, data);
  return rel;
}

export function buildIcons() {
  const written = [
    write('public/brand/logo.svg', logoSvg()),
    write('public/brand/logo-mark.svg', markSvg()),
    write('public/brand/logo-3d.svg', logoSvg3d()),
    write('public/brand/logo-mark-3d.svg', markSvg3d()),
    write('public/brand/logo-mark-3d-header.svg', markSvg3d({ padding: 1, lite: 'header' })),
    write('src/app/icon.svg', markSvg3d({ padding: 1, lite: true })),
  ];
  for (const { file, size, heightFraction } of PNGS) {
    written.push(write(file, encodePng(size, size, renderMark3d({ size, heightFraction }))));
  }
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now();
  const files = buildIcons();
  console.log(
    `icone: ${files.length} file scritti in ${Date.now() - t} ms\n  ${files.join('\n  ')}`,
  );
}

#!/usr/bin/env node
/**
 * Genera il logo e le icone PWA a partire dalla geometria in scripts/lib/logo-geometry.mjs.
 * Node puro, zero dipendenze: i PNG sono rasterizzati e codificati qui (scripts/lib/png.mjs).
 *
 * Output (versionato, rigenerabile in modo deterministico):
 *   public/brand/logo.svg, public/brand/logo-mark.svg, src/app/icon.svg,
 *   src/app/apple-icon.png, public/icons/icon-192.png, icon-512.png, maskable-512.png
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logoSvg, markSvg, renderMark } from './lib/logo-geometry.mjs';
import { encodePng } from './lib/png.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const PNGS = [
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
    write('src/app/icon.svg', markSvg({ padding: 1 })),
  ];
  for (const { file, size, heightFraction } of PNGS) {
    written.push(write(file, encodePng(size, size, renderMark({ size, heightFraction }))));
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

#!/usr/bin/env node
/**
 * Genera, a partire da design-tokens/tokens.json (W3C DTCG), i due artefatti derivati:
 *   - src/styles/tokens.css       tema Tailwind v4 (@theme) + utility del vetro + tipografia
 *   - src/lib/design/tokens.ts    oggetto TS tipizzato (usato dallo stile della mappa)
 *
 * Node puro, nessuna dipendenza. Uso: `node scripts/build-tokens.mjs` (agganciato a predev/prebuild).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = resolve(ROOT, 'design-tokens/tokens.json');
const OUT_CSS = resolve(ROOT, 'src/styles/tokens.css');
const OUT_TS = resolve(ROOT, 'src/lib/design/tokens.ts');

const BASE_FONT_PX = 16;
const HEADER =
  'GENERATO da scripts/build-tokens.mjs a partire da design-tokens/tokens.json. Non modificare a mano.';

/** Cammina l'albero DTCG e restituisce le foglie con percorso e $type ereditato. */
export function flattenTokens(node, path = [], inheritedType) {
  const leaves = [];
  const type = node.$type ?? inheritedType;
  if (Object.hasOwn(node, '$value')) {
    return [{ path, type, value: node.$value, description: node.$description }];
  }
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    // Gruppi semplici (motion, breakpoint) usano direttamente stringhe/numeri come valori.
    if (typeof child === 'string' || typeof child === 'number') {
      leaves.push({ path: [...path, key], type, value: child, description: undefined });
      continue;
    }
    if (typeof child !== 'object' || child === null) continue;
    leaves.push(...flattenTokens(child, [...path, key], type));
  }
  return leaves;
}

/** "44px" -> "2.75rem"; i valori già in rem restano invariati. */
export function toRem(value) {
  const v = String(value).trim();
  const px = /^(-?\d+(?:\.\d+)?)px$/.exec(v);
  if (!px) return v;
  // 9999px (radius.full) è un valore "infinito" per le pillole: va lasciato com'è.
  if (Math.abs(Number(px[1])) >= 1000) return v;
  const rem = Number(px[1]) / BASE_FONT_PX;
  return `${Number.parseFloat(rem.toFixed(4))}rem`;
}

const slug = (parts) => parts.join('-');
const fontSlug = (family) =>
  family
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function fontStack(families) {
  const [first, ...rest] = families;
  // Se next/font definisce --font-<nome> la usiamo, altrimenti ricadiamo sul nome della famiglia.
  const head = `var(--font-${fontSlug(first)}, "${first}")`;
  const tail = rest.map((f) => (f.includes(' ') ? `"${f}"` : f));
  return [head, ...tail].join(', ');
}

/** "rgba(255,255,255,0.65)" -> versione più opaca da usare senza backdrop-filter. */
export function opaqueFallback(rgba) {
  const m = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(rgba);
  if (!m) return rgba;
  const alpha = Math.min(0.98, Number(m[4]) + 0.3);
  return `rgba(${m[1]},${m[2]},${m[3]},${Number.parseFloat(alpha.toFixed(2))})`;
}

function resolveAlias(ref, tokens) {
  const m = /^\{(.+)\}$/.exec(ref);
  if (!m) return ref;
  let cur = tokens;
  for (const part of m[1].split('.')) cur = cur?.[part];
  if (!cur || !Object.hasOwn(cur, '$value'))
    throw new Error(`Riferimento token non risolvibile: ${ref}`);
  return cur.$value;
}

export function generateTokens(tokens) {
  const colors = flattenTokens(tokens.color, [], 'color');
  const families = flattenTokens(tokens.font.family, [], 'fontFamily');
  const space = flattenTokens(tokens.space, [], 'dimension');
  const radius = flattenTokens(tokens.radius, [], 'dimension');
  const typography = flattenTokens(tokens.typography, [], 'typography');
  const glass = Object.entries(tokens.glass).filter(([k]) => !k.startsWith('$'));
  const duration = flattenTokens(tokens.motion.duration, []);
  const easing = flattenTokens(tokens.motion.easing, []);
  const breakpoints = flattenTokens(tokens.breakpoint, []);

  // ───────────────────────────── CSS ─────────────────────────────
  const theme = [];
  theme.push('  /* Colori */');
  for (const c of colors) theme.push(`  --color-${slug(c.path)}: ${c.value};`);
  theme.push('', '  /* Spaziature (rem: seguono il testo ingrandito del sistema) */');
  for (const s of space) theme.push(`  --spacing-${slug(s.path)}: ${toRem(s.value)};`);
  theme.push('', '  /* Raggi */');
  for (const r of radius) theme.push(`  --radius-${slug(r.path)}: ${toRem(r.value)};`);
  theme.push('', '  /* Dimensioni del testo (con altezza di riga, peso e tracking) */');
  for (const t of typography) {
    const name = slug(t.path);
    theme.push(`  --text-${name}: ${toRem(t.value.fontSize)};`);
    theme.push(`  --text-${name}--line-height: ${toRem(t.value.lineHeight)};`);
    theme.push(`  --text-${name}--font-weight: ${t.value.fontWeight};`);
    theme.push(`  --text-${name}--letter-spacing: ${t.value.letterSpacing};`);
  }
  theme.push('', '  /* Easing */');
  for (const e of easing) theme.push(`  --ease-${slug(e.path)}: ${e.value};`);
  theme.push('', '  /* Breakpoint */');
  for (const b of breakpoints) {
    if (b.path[0] === 'container-max') continue;
    theme.push(`  --breakpoint-${slug(b.path)}: ${b.value};`);
  }

  const fontTheme = families.map((f) => `  --font-${slug(f.path)}: ${fontStack(f.value)};`);

  const root = [];
  for (const d of duration) root.push(`  --motion-duration-${slug(d.path)}: ${d.value};`);
  const containerMax = breakpoints.find((b) => b.path[0] === 'container-max');
  if (containerMax) root.push(`  --size-container-max: ${containerMax.value};`);

  const utilities = [];
  glass.forEach(([key, g]) => {
    const level = key.replace('level-', '');
    utilities.push(
      `@utility glass-${level} {`,
      `  /* Fallback senza backdrop-filter: stessa luce, più opaco, così il testo resta leggibile. */`,
      `  background: ${opaqueFallback(g.background)};`,
      `  border: 1px solid ${g.stroke};`,
      `  box-shadow: ${g.shadow};`,
      `  @supports ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px))) {`,
      `    background: ${g.background};`,
      `    -webkit-backdrop-filter: blur(${g.blur});`,
      `    backdrop-filter: blur(${g.blur});`,
      `  }`,
      `  @media (prefers-reduced-transparency: reduce) {`,
      `    background: ${opaqueFallback(g.background)};`,
      `    -webkit-backdrop-filter: none;`,
      `    backdrop-filter: none;`,
      `  }`,
      `}`,
      '',
    );
  });

  const typeUtilities = typography.map((t) => {
    const name = slug(t.path);
    const family = typeof t.value.fontFamily === 'string' ? t.value.fontFamily : '';
    const ref = /^\{font\.family\.(.+)\}$/.exec(family);
    const fam = ref ? `var(--font-${ref[1]})` : 'var(--font-body)';
    // verifica che l'alias esista davvero
    resolveAlias(family, tokens);
    return [
      `@utility type-${name} {`,
      `  font-family: ${fam};`,
      `  font-size: ${toRem(t.value.fontSize)};`,
      `  line-height: ${toRem(t.value.lineHeight)};`,
      `  font-weight: ${t.value.fontWeight};`,
      `  letter-spacing: ${t.value.letterSpacing};`,
      `}`,
      '',
    ].join('\n');
  });

  const css = [
    `/* ${HEADER} */`,
    '',
    '/* static: tutte le variabili restano disponibili (mappa, valori arbitrari), non solo quelle usate da una utility. */',
    '@theme static {',
    ...theme,
    '',
    "  /* Font: usano la variabile di next/font se presente (classe sull'elemento <html>) */",
    ...fontTheme,
    '}',
    '',
    ':root {',
    ...root,
    '}',
    '',
    '/* Livelli di vetro (Elevation & Depth) */',
    ...utilities,
    '/* Stili tipografici completi: famiglia + dimensione + riga + peso + tracking */',
    ...typeUtilities,
  ].join('\n');

  // ───────────────────────────── TS ─────────────────────────────
  const obj = (entries) =>
    `{\n${entries.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n}`;
  const group = (prefix) =>
    colors.filter((c) => c.path[0] === prefix).map((c) => [slug(c.path.slice(1)), c.value]);
  const baseColors = colors.filter((c) => !['status', 'waste', 'brand'].includes(c.path[0]));

  const ts = [
    `/* ${HEADER} */`,
    '',
    `export const colors = ${obj(colors.map((c) => [slug(c.path), c.value]))} as const;`,
    '',
    `/** Solo i colori del sistema Material (senza brand/status/waste). */`,
    `export const systemColors = ${obj(baseColors.map((c) => [slug(c.path), c.value]))} as const;`,
    '',
    `/** Colori per categoria di rifiuto (stessi valori di --color-waste-*). */`,
    `export const wasteColors = ${obj(group('waste'))} as const;`,
    '',
    `/** Colori per stato della segnalazione (stessi valori di --color-status-*). */`,
    `export const statusColors = ${obj(group('status'))} as const;`,
    '',
    `export const brandColors = ${obj(group('brand'))} as const;`,
    '',
    `export const fontFamilies = ${JSON.stringify(
      Object.fromEntries(families.map((f) => [slug(f.path), f.value])),
      null,
      2,
    )} as const;`,
    '',
    `export const typography = ${JSON.stringify(
      Object.fromEntries(
        typography.map((t) => [
          slug(t.path),
          {
            fontFamily: resolveAlias(t.value.fontFamily, tokens)[0],
            fontSizePx: Number.parseFloat(t.value.fontSize),
            lineHeightPx: Number.parseFloat(t.value.lineHeight),
            fontWeight: t.value.fontWeight,
            letterSpacing: t.value.letterSpacing,
          },
        ]),
      ),
      null,
      2,
    )} as const;`,
    '',
    `export const spacing = ${obj(space.map((s) => [slug(s.path), s.value]))} as const;`,
    '',
    `export const radius = ${obj(radius.map((r) => [slug(r.path), r.value]))} as const;`,
    '',
    `export const glass = ${JSON.stringify(Object.fromEntries(glass), null, 2)} as const;`,
    '',
    `export const motion = ${JSON.stringify(
      {
        duration: Object.fromEntries(duration.map((d) => [slug(d.path), d.value])),
        easing: Object.fromEntries(easing.map((e) => [slug(e.path), e.value])),
      },
      null,
      2,
    )} as const;`,
    '',
    `export const breakpoints = ${obj(breakpoints.map((b) => [slug(b.path), b.value]))} as const;`,
    '',
    `export type ColorToken = keyof typeof colors;`,
    `export type WasteColorToken = keyof typeof wasteColors;`,
    `export type StatusColorToken = keyof typeof statusColors;`,
    '',
  ].join('\n');

  return { css: `${css}\n`, ts };
}

export function build({ source = SOURCE, outCss = OUT_CSS, outTs = OUT_TS } = {}) {
  const tokens = JSON.parse(readFileSync(source, 'utf8'));
  const { css, ts } = generateTokens(tokens);
  for (const [file, content] of [
    [outCss, css],
    [outTs, ts],
  ]) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return { outCss, outTs };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { outCss, outTs } = build();
  console.log(
    `token: scritti ${outCss.replace(`${ROOT}/`, '')} e ${outTs.replace(`${ROOT}/`, '')}`,
  );
}

#!/usr/bin/env node
/**
 * Genera src/components/ui/icons.generated.ts: sottoinsieme locale di icone Material (SVG inline).
 * Nessun font e nessuna richiesta a Google a runtime.
 *
 * Fonte: pacchetto @material-symbols/svg-400, variante "rounded" (Apache-2.0):
 *   pnpm add -D @material-symbols/svg-400 && pnpm material-icons
 * Opzione: --from <cartella con i file rounded/<nome>.svg>
 *
 * Per aggiungere un'icona: aggiungere il nome (snake_case di Material Symbols) a ICON_NAMES e rigenerare.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'src/components/ui/icons.generated.ts');

export const ICON_NAMES = [
  'account_balance',
  'add',
  'add_a_photo',
  'arrow_back',
  'arrow_forward',
  'assignment_turned_in',
  'badge',
  'bar_chart',
  'bolt',
  'chair',
  'check_circle',
  'checklist',
  'chevron_right',
  'close',
  'cloud_off',
  'content_copy',
  'dashboard',
  'delete',
  'delete_forever',
  'description',
  'devices_other',
  'directions',
  'download',
  'eco',
  'edit_location_alt',
  'emoji_events',
  'engineering',
  'error',
  'event',
  'expand_less',
  'expand_more',
  'flag',
  'forum',
  'gavel',
  'gps_fixed',
  'gps_off',
  'groups',
  'handshake',
  'health_and_safety',
  'history',
  'hourglass_empty',
  'info',
  'key',
  'language',
  'layers',
  'local_shipping',
  'location_on',
  'lock',
  'login',
  'logout',
  'mail',
  'map',
  'military_tech',
  'more_horiz',
  'my_location',
  'notifications',
  'open_in_new',
  'person',
  'photo_camera',
  'photo_library',
  'policy',
  'public',
  'recycling',
  'replay',
  'rocket_launch',
  'route',
  'satellite_alt',
  'schedule',
  'school',
  'search',
  'send',
  'settings',
  'share',
  'shield',
  'storefront',
  'task_alt',
  'timer',
  'tune',
  'verified',
  'visibility',
  'visibility_off',
  'volunteer_activism',
  'warning',
];

export function parseSvg(svg, name) {
  const viewBox = /viewBox="([^"]+)"/.exec(svg)?.[1];
  if (!viewBox) throw new Error(`viewBox mancante in ${name}`);
  const paths = [...svg.matchAll(/<path\b([^>]*)>/g)]
    .filter(([, attrs]) => !/fill="none"/.test(attrs))
    .map(([, attrs]) => /\bd="([^"]+)"/.exec(attrs)?.[1])
    .filter(Boolean);
  if (paths.length === 0) throw new Error(`nessun tracciato in ${name}`);
  return { viewBox, d: paths.join(' ') };
}

export function render(icons, source) {
  const body = Object.entries(icons)
    .map(
      ([name, { viewBox, d }]) =>
        `  ${name}: { viewBox: ${JSON.stringify(viewBox)}, d: ${JSON.stringify(d)} },`,
    )
    .join('\n');
  return [
    `/* GENERATO da scripts/build-material-icons.mjs. Non modificare a mano. */`,
    `/* Fonte: ${source}. Licenza Apache-2.0. */`,
    '',
    'export interface IconData {',
    '  viewBox: string;',
    '  d: string;',
    '}',
    '',
    `export const ICONS = {`,
    body,
    `} as const satisfies Record<string, IconData>;`,
    '',
    'export type IconName = keyof typeof ICONS;',
    '',
  ].join('\n');
}

function main() {
  const fromIdx = process.argv.indexOf('--from');
  const dir =
    fromIdx > -1
      ? resolve(process.argv[fromIdx + 1])
      : join(ROOT, 'node_modules/@material-symbols/svg-400/rounded');
  if (!existsSync(dir)) {
    console.error(
      `Cartella non trovata: ${dir}\nInstalla la fonte con: pnpm add -D @material-symbols/svg-400`,
    );
    process.exit(1);
  }
  const icons = {};
  for (const name of ICON_NAMES) {
    icons[name] = parseSvg(readFileSync(join(dir, `${name}.svg`), 'utf8'), name);
  }
  writeFileSync(OUT, render(icons, '@material-symbols/svg-400 (rounded)'));
  console.log(`icone Material: ${ICON_NAMES.length} scritte in ${OUT.replace(`${ROOT}/`, '')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

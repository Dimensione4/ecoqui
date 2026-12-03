/**
 * Geometria del logo Ecoqui: un'unica fonte per SVG e PNG.
 * Segnaposto della mappa con una foglia; il puntino in alto a destra è l'"ecco!" (notifica / esclamazione).
 * Coordinate in uno spazio 64x64.
 */
export const GREEN = '#137333';
export const WHITE = '#ffffff';

const K = 0.5523; // approssimazione del cerchio con 4 curve di Bézier

export function circle(cx, cy, r) {
  return [
    ['M', cx + r, cy],
    ['C', cx + r, cy + K * r, cx + K * r, cy + r, cx, cy + r],
    ['C', cx - K * r, cy + r, cx - r, cy + K * r, cx - r, cy],
    ['C', cx - r, cy - K * r, cx - K * r, cy - r, cx, cy - r],
    ['C', cx + K * r, cy - r, cx + r, cy - K * r, cx + r, cy],
    ['Z'],
  ];
}

/** Segmento con spessore, estremi netti. */
export function bar(x1, y1, x2, y2, width) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const nx = (-dy / len) * (width / 2);
  const ny = (dx / len) * (width / 2);
  return [
    ['M', x1 + nx, y1 + ny],
    ['L', x2 + nx, y2 + ny],
    ['L', x2 - nx, y2 - ny],
    ['L', x1 - nx, y1 - ny],
    ['Z'],
  ];
}

const PIN = [
  ['M', 32, 60],
  ['C', 22, 49, 10, 39, 10, 26],
  ['C', 10, 13.85, 19.85, 4, 32, 4],
  ['C', 44.15, 4, 54, 13.85, 54, 26],
  ['C', 54, 39, 42, 49, 32, 60],
  ['Z'],
];

const LEAF = [['M', 23, 36], ['C', 22, 24, 31, 16, 43, 16], ['C', 43, 28, 35, 36, 23, 36], ['Z']];

/** Livelli in ordine di disegno (l'ultimo copre i precedenti). */
export const MARK_LAYERS = [
  { name: 'pin', color: GREEN, path: PIN },
  { name: 'leaf', color: WHITE, path: LEAF },
  { name: 'stem', color: WHITE, path: bar(19.6, 39.4, 23.8, 35.2, 2.2) },
  { name: 'vein', color: GREEN, path: bar(24.2, 34.8, 37.2, 21.8, 1.6) },
  { name: 'badge-ring', color: WHITE, path: circle(51, 12, 8.4) },
  { name: 'badge', color: GREEN, path: circle(51, 12, 5.3) },
];

const num = (n) => Number.parseFloat(n.toFixed(2)).toString();

export function pathToSvg(path) {
  return path.map(([cmd, ...args]) => `${cmd}${args.map(num).join(' ')}`).join('');
}

/** Appiattisce un tracciato (M, L, C, Z) in poligoni. */
export function flatten(path, steps = 14) {
  const polys = [];
  let cur = null;
  let pos = [0, 0];
  for (const [cmd, ...a] of path) {
    if (cmd === 'M') {
      cur = [[a[0], a[1]]];
      polys.push(cur);
      pos = [a[0], a[1]];
    } else if (cmd === 'L') {
      cur.push([a[0], a[1]]);
      pos = [a[0], a[1]];
    } else if (cmd === 'C') {
      const [x0, y0] = pos;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const u = 1 - t;
        cur.push([
          u * u * u * x0 + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t * t * t * a[4],
          u * u * u * y0 + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t * t * t * a[5],
        ]);
      }
      pos = [a[4], a[5]];
    } else if (cmd !== 'Z') {
      throw new Error(`Comando non supportato: ${cmd}`);
    }
  }
  return polys;
}

export function bounds(layers = MARK_LAYERS) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const layer of layers) {
    for (const poly of flatten(layer.path)) {
      for (const [x, y] of poly) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

function layerSvg(layer) {
  return `<path fill="${layer.color}" d="${pathToSvg(layer.path)}"/>`;
}

/** Simbolo da solo, viewBox quadrato centrato sul disegno. */
export function markSvg({ padding = 2, title = 'Ecoqui' } = {}) {
  const b = bounds();
  const side = Math.max(b.width, b.height) + padding * 2;
  const x = (b.minX + b.maxX) / 2 - side / 2;
  const y = (b.minY + b.maxY) / 2 - side / 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(x)} ${num(y)} ${num(side)} ${num(side)}" width="64" height="64" role="img" aria-labelledby="t">`,
    `<title id="t">${title}</title>`,
    ...MARK_LAYERS.map(layerSvg),
    '</svg>',
    '',
  ].join('\n');
}

/** Logo orizzontale: simbolo + scritta. La scritta usa il font di sistema se Bricolage Grotesque non c'è. */
export function logoSvg({ title = 'Ecoqui' } = {}) {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 228 64" width="228" height="64" role="img" aria-labelledby="t">',
    `<title id="t">${title}</title>`,
    '<g transform="translate(-4 0)">',
    ...MARK_LAYERS.map(layerSvg),
    '</g>',
    `<text x="64" y="45" fill="${GREEN}" font-family="'Bricolage Grotesque', 'Atkinson Hyperlegible Next', system-ui, sans-serif" font-size="38" font-weight="800" letter-spacing="-1">ecoqui</text>`,
    '</svg>',
    '',
  ].join('\n');
}

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Rasterizza il simbolo su uno sfondo pieno (supercampionamento 3x3).
 * @param {{size:number, heightFraction:number, background:string}} opts
 *   heightFraction: quota dell'altezza della tela occupata dal simbolo.
 * @returns {Uint8Array} RGB
 */
export function renderMark({ size, heightFraction, background = WHITE }) {
  const b = bounds();
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const unit = (size * heightFraction) / b.height; // pixel per unità
  const layers = MARK_LAYERS.map((l) => {
    const polys = flatten(l.path);
    const pts = polys.flat();
    return {
      rgb: hexToRgb(l.color),
      polys,
      minX: Math.min(...pts.map((p) => p[0])),
      maxX: Math.max(...pts.map((p) => p[0])),
      minY: Math.min(...pts.map((p) => p[1])),
      maxY: Math.max(...pts.map((p) => p[1])),
    };
  }).reverse(); // dal più alto al più basso
  const bg = hexToRgb(background);
  const out = new Uint8Array(size * size * 3);
  const SS = 3;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let bl = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const mx = cx + (px + (sx + 0.5) / SS - size / 2) / unit;
          const my = cy + (py + (sy + 0.5) / SS - size / 2) / unit;
          let color = bg;
          for (const l of layers) {
            if (mx < l.minX || mx > l.maxX || my < l.minY || my > l.maxY) continue;
            if (l.polys.some((poly) => pointInPoly(mx, my, poly))) {
              color = l.rgb;
              break;
            }
          }
          r += color[0];
          g += color[1];
          bl += color[2];
        }
      }
      const i = (py * size + px) * 3;
      const n = SS * SS;
      out[i] = Math.round(r / n);
      out[i + 1] = Math.round(g / n);
      out[i + 2] = Math.round(bl / n);
    }
  }
  return out;
}

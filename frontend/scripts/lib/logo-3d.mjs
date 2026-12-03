/**
 * Logo Ecoqui in versione "3D": stessa sagoma e stessa palette di logo-geometry.mjs, ma con sfumature,
 * bordo smussato (bevel), riflesso morbido e ombra a terra. Una sola descrizione dei livelli (con "paint"
 * solido, lineare o radiale) produce sia l'SVG sia il raster dei PNG, così i due non possono divergere.
 * Coordinate nello stesso spazio 64x64 del simbolo piatto.
 */
import {
  GREEN,
  WHITE,
  bounds,
  circle,
  flatten,
  pathToSvg,
  MARK_LAYERS,
} from './logo-geometry.mjs';

// Tonalità derivate da GREEN (#137333): stessa famiglia, più chiare in alto a sinistra, più scure in basso a destra.
const LIGHT = '#3fb36a';
const MID = GREEN;
const DEEP = '#0a4a22';
const RIM_LIGHT = '#8be8ae';
const RIM_DARK = '#053a1a';
const LEAF_LIGHT = '#ffffff';
const LEAF_SHADE = '#cfe8d7';

const K = 0.5523;

function ellipse(cx, cy, rx, ry) {
  return [
    ['M', cx + rx, cy],
    ['C', cx + rx, cy + K * ry, cx + K * rx, cy + ry, cx, cy + ry],
    ['C', cx - K * rx, cy + ry, cx - rx, cy + K * ry, cx - rx, cy],
    ['C', cx - rx, cy - K * ry, cx - K * rx, cy - ry, cx, cy - ry],
    ['C', cx + K * rx, cy - ry, cx + rx, cy - K * ry, cx + rx, cy],
    ['Z'],
  ];
}

/** Stesso tracciato, scalato attorno a (cx, cy) e traslato: serve per il bevel e le ombre. */
function transform(path, { cx = 0, cy = 0, scale = 1, dx = 0, dy = 0 } = {}) {
  return path.map(([cmd, ...a]) => [
    cmd,
    ...a.map((v, i) => (i % 2 === 0 ? cx + (v - cx) * scale + dx : cy + (v - cy) * scale + dy)),
  ]);
}

const PIN = MARK_LAYERS.find((l) => l.name === 'pin').path;
const LEAF = MARK_LAYERS.find((l) => l.name === 'leaf').path;
const STEM = MARK_LAYERS.find((l) => l.name === 'stem').path;
const VEIN = MARK_LAYERS.find((l) => l.name === 'vein').path;
const RING = MARK_LAYERS.find((l) => l.name === 'badge-ring').path;
const BADGE = MARK_LAYERS.find((l) => l.name === 'badge').path;

// Il corpo è il pin rimpicciolito: la fascia che resta scoperta è il bordo smussato.
const BODY = transform(PIN, { cx: 32, cy: 28, scale: 0.925, dy: -0.2 });

const linear = (from, to, stops) => ({ type: 'linear', from, to, stops });
const radial = (c, rx, ry, stops) => ({ type: 'radial', c, rx, ry, stops });
const solid = (color, alpha = 1) => ({ type: 'solid', color, alpha });

/**
 * Livelli in ordine di disegno. `lite` = true: restano nel set semplificato per le dimensioni minime
 * (favicon 16/32): niente ombra, riflessi e bevel, solo corpo sfumato + simbolo.
 */
export const MARK_3D_LAYERS = [
  {
    name: 'ground-shadow',
    path: ellipse(32, 60.6, 12, 2.4),
    paint: radial([32, 60.6], 12, 2.4, [
      [0, '#000000', 0.34],
      [1, '#000000', 0],
    ]),
  },
  {
    name: 'rim',
    lite: true,
    path: PIN,
    paint: linear([14, 6], [50, 56], [
      [0, RIM_LIGHT, 1],
      [0.45, MID, 1],
      [1, RIM_DARK, 1],
    ]),
  },
  {
    name: 'body',
    lite: true,
    path: BODY,
    paint: linear([18, 8], [46, 52], [
      [0, LIGHT, 1],
      [0.55, MID, 1],
      [1, DEEP, 1],
    ]),
  },
  {
    name: 'sheen',
    path: BODY,
    paint: radial([23, 14], 24, 20, [
      [0, '#ffffff', 0.42],
      [0.6, '#ffffff', 0.08],
      [1, '#ffffff', 0],
    ]),
  },
  {
    name: 'leaf-shadow',
    path: transform(LEAF, { dx: 0.7, dy: 1.2 }),
    paint: solid('#04290f', 0.32),
  },
  {
    name: 'leaf',
    lite: true,
    path: LEAF,
    paint: linear([24, 17], [40, 36], [
      [0, LEAF_LIGHT, 1],
      [1, LEAF_SHADE, 1],
    ]),
  },
  { name: 'stem', lite: true, path: STEM, paint: solid(WHITE) },
  { name: 'vein', lite: true, path: VEIN, paint: solid(MID) },
  {
    name: 'badge-shadow',
    path: transform(RING, { dx: 0.6, dy: 1.1 }),
    paint: solid('#04290f', 0.3),
  },
  {
    name: 'badge-ring',
    lite: true,
    path: RING,
    paint: linear([45, 5], [57, 19], [
      [0, '#ffffff', 1],
      [1, LEAF_SHADE, 1],
    ]),
  },
  {
    name: 'badge',
    lite: true,
    path: BADGE,
    paint: radial([49.4, 10.2], 7, 7, [
      [0, LIGHT, 1],
      [1, DEEP, 1],
    ]),
  },
  {
    name: 'badge-glint',
    path: circle(49.6, 10.4, 1.5),
    paint: solid('#ffffff', 0.55),
  },
];

const num = (n) => Number.parseFloat(n.toFixed(2)).toString();

function defsFor(layers, prefix) {
  const defs = [];
  const refs = new Map();
  for (const layer of layers) {
    const p = layer.paint;
    if (p.type === 'solid') continue;
    const id = `${prefix}-${layer.name}`;
    refs.set(layer.name, `url(#${id})`);
    const stops = p.stops
      .map(
        ([o, c, a]) =>
          `<stop offset="${num(o)}" stop-color="${c}"${a < 1 ? ` stop-opacity="${num(a)}"` : ''}/>`,
      )
      .join('');
    if (p.type === 'linear') {
      defs.push(
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${num(p.from[0])}" y1="${num(p.from[1])}" x2="${num(p.to[0])}" y2="${num(p.to[1])}">${stops}</linearGradient>`,
      );
    } else {
      // gradiente radiale ellittico: cerchio unitario trasformato in rx x ry
      defs.push(
        `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${num(p.c[0])} ${num(p.c[1])}) scale(${num(p.rx)} ${num(p.ry)})">${stops}</radialGradient>`,
      );
    }
  }
  return { defs, refs };
}

function layerSvg(layer, refs) {
  const p = layer.paint;
  const d = pathToSvg(layer.path);
  if (p.type === 'solid') {
    return `<path fill="${p.color}"${p.alpha < 1 ? ` fill-opacity="${num(p.alpha)}"` : ''} d="${d}"/>`;
  }
  return `<path fill="${refs.get(layer.name)}" d="${d}"/>`;
}

/** `lite` = true: set minimo (favicon); 'header': minimo + riflesso morbido, nitido anche a 32-40 px. */
function activeLayers(lite) {
  if (lite === 'header') return MARK_3D_LAYERS.filter((l) => l.lite || l.name === 'sheen');
  return lite ? MARK_3D_LAYERS.filter((l) => l.lite) : MARK_3D_LAYERS;
}

/** Corpo del simbolo (defs + path), senza <svg>: lo riusano markSvg3d e logoSvg3d. */
function markBody(lite, prefix) {
  const layers = activeLayers(lite);
  const { defs, refs } = defsFor(layers, prefix);
  return [`<defs>${defs.join('')}</defs>`, ...layers.map((l) => layerSvg(l, refs))];
}

/** Simbolo 3D da solo. Il viewBox include l'ombra a terra (che esce di poco sotto la punta). */
export function markSvg3d({ padding = 2, title = 'Ecoqui', lite = false } = {}) {
  const b = bounds();
  const bottom = lite ? b.maxY : b.maxY + 3.6;
  const height = bottom - b.minY;
  const side = Math.max(b.width, height) + padding * 2;
  const x = (b.minX + b.maxX) / 2 - side / 2;
  const y = (b.minY + bottom) / 2 - side / 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${num(x)} ${num(y)} ${num(side)} ${num(side)}" width="64" height="64" role="img" aria-labelledby="t">`,
    `<title id="t">${title}</title>`,
    ...markBody(lite, 'eq'),
    '</svg>',
    '',
  ].join('\n');
}

/** Logo orizzontale 3D: simbolo con ombra + scritta nitida (testo vero, non tracciati). */
export function logoSvg3d({ title = 'Ecoqui' } = {}) {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 228 68" width="228" height="68" role="img" aria-labelledby="t">',
    `<title id="t">${title}</title>`,
    '<g transform="translate(-4 0)">',
    ...markBody(false, 'eq'),
    '</g>',
    `<text x="64" y="45" fill="${GREEN}" font-family="'Bricolage Grotesque', 'Atkinson Hyperlegible Next', system-ui, sans-serif" font-size="38" font-weight="800" letter-spacing="-1">ecoqui</text>`,
    '</svg>',
    '',
  ].join('\n');
}

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function stopColor(stops, t) {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stops.length; i++) {
    const [o1, c1, a1] = stops[i];
    const [o0, c0, a0] = stops[i - 1];
    if (x <= o1) {
      const f = o1 === o0 ? 0 : (x - o0) / (o1 - o0);
      const r0 = hexToRgb(c0);
      const r1 = hexToRgb(c1);
      return [
        r0[0] + (r1[0] - r0[0]) * f,
        r0[1] + (r1[1] - r0[1]) * f,
        r0[2] + (r1[2] - r0[2]) * f,
        a0 + (a1 - a0) * f,
      ];
    }
  }
  const [, c, a] = stops[stops.length - 1];
  return [...hexToRgb(c), a];
}

/** Colore e opacità di un paint nel punto (x, y). */
export function paintAt(paint, x, y) {
  if (paint.type === 'solid') return [...hexToRgb(paint.color), paint.alpha];
  if (paint.type === 'linear') {
    const dx = paint.to[0] - paint.from[0];
    const dy = paint.to[1] - paint.from[1];
    const t = ((x - paint.from[0]) * dx + (y - paint.from[1]) * dy) / (dx * dx + dy * dy);
    return stopColor(paint.stops, t);
  }
  const t = Math.hypot((x - paint.c[0]) / paint.rx, (y - paint.c[1]) / paint.ry);
  return stopColor(paint.stops, t);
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

/**
 * Rasterizza il simbolo 3D su sfondo pieno (supercampionamento 3x3, composizione alpha).
 * Stessa firma di renderMark: heightFraction è la quota dell'altezza della tela occupata dal pin.
 * @returns {Uint8Array} RGB
 */
export function renderMark3d({ size, heightFraction, background = WHITE }) {
  const b = bounds();
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;
  const unit = (size * heightFraction) / b.height;
  const layers = MARK_3D_LAYERS.map((l) => {
    const polys = flatten(l.path);
    const pts = polys.flat();
    return {
      paint: l.paint,
      polys,
      minX: Math.min(...pts.map((p) => p[0])),
      maxX: Math.max(...pts.map((p) => p[0])),
      minY: Math.min(...pts.map((p) => p[1])),
      maxY: Math.max(...pts.map((p) => p[1])),
    };
  });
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
          let c = bg;
          for (const l of layers) {
            if (mx < l.minX || mx > l.maxX || my < l.minY || my > l.maxY) continue;
            if (!l.polys.some((poly) => pointInPoly(mx, my, poly))) continue;
            const [pr, pg, pb, pa] = paintAt(l.paint, mx, my);
            c = [c[0] + (pr - c[0]) * pa, c[1] + (pg - c[1]) * pa, c[2] + (pb - c[2]) * pa];
          }
          r += c[0];
          g += c[1];
          bl += c[2];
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

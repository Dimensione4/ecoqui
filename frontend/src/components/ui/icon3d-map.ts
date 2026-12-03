import type { WasteCategory } from '@/lib/api/schemas';

/**
 * Illustrazioni 3D (Fluent Emoji, MIT: vedi public/icons3d/LICENSE-FLUENT-EMOJI.txt).
 * Nome semantico -> nome file senza suffisso di dimensione (public/icons3d/<file>-128.webp e -256.webp).
 */
export const ICONS_3D = {
  // azioni
  camera: 'camera-with-flash',
  gallery: 'framed-picture',
  map: 'world-map',
  report: 'round-pushpin',
  megaphone: 'megaphone',
  // persone e luoghi
  cleanup: 'broom',
  gloves: 'gloves',
  volunteers: 'handshake',
  profile: 'bust-in-silhouette',
  municipality: 'classical-building',
  office: 'office-building',
  // categorie di rifiuto
  plastic: 'cup-with-straw',
  paper: 'newspaper',
  glass: 'wine-glass',
  metal: 'canned-food',
  organic: 'fallen-leaf',
  residual: 'wastebasket',
  bulky: 'couch-and-lamp',
  weee: 'laptop',
  tyres: 'wheel',
  construction: 'brick',
  hazardous: 'biohazard',
  mixed: 'package',
  unknown: 'red-question-mark',
  // stati vuoti, avvisi, dashboard
  seedling: 'seedling',
  sparkles: 'sparkles',
  celebrate: 'party-popper',
  warning: 'warning',
  clipboard: 'clipboard',
  chart: 'bar-chart',
  timer: 'stopwatch',
  waiting: 'hourglass-not-done',
  route: 'delivery-truck',
  verified: 'check-mark-button',
  search: 'magnifying-glass-tilted-left',
  trophy: 'trophy',
} as const;

export type Icon3DName = keyof typeof ICONS_3D;

/** Illustrazione 3D di ogni categoria di rifiuto del backend. */
export const CATEGORY_ICON_3D: Record<WasteCategory, Icon3DName> = {
  plastic: 'plastic',
  paper: 'paper',
  glass: 'glass',
  metal: 'metal',
  organic: 'organic',
  residual: 'residual',
  bulky: 'bulky',
  weee: 'weee',
  tyres: 'tyres',
  construction: 'construction',
  hazardous: 'hazardous',
  mixed: 'mixed',
  unknown: 'unknown',
};

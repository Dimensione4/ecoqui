/**
 * Illustrazioni 3D del set "3dicons" di Vijay Verma (CC0: vedi public/icons3d/LICENSE-3DICONS.txt),
 * stile premium, angolo frontale. Nome semantico -> nome file senza suffisso di dimensione
 * (public/icons3d/<file>-96.webp, -192.webp e -384.webp).
 *
 * Le categorie di rifiuto non stanno qui: il set non ha bottiglie, pneumatici, mattoni o divani,
 * quindi usano CategoryTile (tessera 3D disegnata in CSS/SVG, stessa palette grafite, oro e verde).
 */
export const ICONS_3D = {
  // azioni
  camera: 'camera',
  gallery: 'picture',
  map: 'map-pin',
  report: 'pin',
  megaphone: 'megaphone',
  // persone, luoghi, riconoscimenti
  cleanup: 'trash-can',
  volunteers: 'heart',
  profile: 'boy',
  municipality: 'flag',
  office: 'file-text',
  medal: 'medal',
  trophy: 'trophy',
  // stati vuoti, avvisi, dashboard
  seedling: 'sun',
  sparkles: 'star',
  celebrate: 'trophy',
  warning: 'fire',
  alert: 'bell',
  clipboard: 'notebook',
  calendar: 'calender',
  chart: 'chart',
  timer: 'clock',
  waiting: 'clock',
  route: 'rocket',
  verified: 'tick',
  search: 'zoom',
} as const;

export type Icon3DName = keyof typeof ICONS_3D;

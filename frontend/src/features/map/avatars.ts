import { AVATAR_KEYS, DEFAULT_AVATAR, isAvatarKey, type AvatarKey } from '@/lib/api/schemas';

export { AVATAR_KEYS, DEFAULT_AVATAR, isAvatarKey, type AvatarKey };

/** Nomi italiani degli avatar (per lettori di schermo e selettori). */
export const AVATAR_LABELS: Record<AvatarKey, string> = {
  seedling: 'Germoglio',
  deciduous_tree: 'Albero',
  recycling: 'Riciclo',
  broom: 'Scopa',
  leaf: 'Foglia',
  sunflower: 'Girasole',
  hedgehog: 'Riccio',
  fox: 'Volpe',
  owl: 'Gufo',
  honeybee: 'Ape',
  turtle: 'Tartaruga',
  globe: 'Pianeta',
};

/** Percorso dell'avatar 3D: 128 px (schede grandi) o 64 px (pin, righe compatte). */
export function avatarSrc(key: string, size: 64 | 128 = 64): string {
  const safe = isAvatarKey(key) ? key : DEFAULT_AVATAR;
  return size === 64 ? `/icons3d/avatars/${safe}-64.webp` : `/icons3d/avatars/${safe}.webp`;
}

/**
 * Avatar 3D del profilo (Fluent Emoji, MIT: public/icons3d/LICENSE-FLUENT-EMOJI.txt).
 * Le chiavi sono un contratto condiviso con il backend e con la mappa: non cambiarle.
 * `src` = 128 px (scelta e profilo), `srcSmall` = 64 px (segnaposto sulla mappa).
 */
export const AVATAR_KEYS = [
  'seedling',
  'deciduous_tree',
  'recycling',
  'broom',
  'leaf',
  'sunflower',
  'hedgehog',
  'fox',
  'owl',
  'honeybee',
  'turtle',
  'globe',
] as const;

export type AvatarKey = (typeof AVATAR_KEYS)[number];

export interface Avatar {
  key: AvatarKey;
  /** Nome in italiano (le altre lingue stanno in messages: publicProfile.avatars.<key>). */
  label: string;
  src: string;
  srcSmall: string;
}

const LABELS: Record<AvatarKey, string> = {
  seedling: 'Germoglio',
  deciduous_tree: 'Albero',
  recycling: 'Riciclo',
  broom: 'Scopa',
  leaf: 'Foglia al vento',
  sunflower: 'Girasole',
  hedgehog: 'Riccio',
  fox: 'Volpe',
  owl: 'Gufo',
  honeybee: 'Ape',
  turtle: 'Tartaruga',
  globe: 'Mondo',
};

export const AVATARS: readonly Avatar[] = AVATAR_KEYS.map((key) => ({
  key,
  label: LABELS[key],
  src: `/icons3d/avatars/${key}.webp`,
  srcSmall: `/icons3d/avatars/${key}-64.webp`,
}));

export const DEFAULT_AVATAR: AvatarKey = 'seedling';

export function isAvatarKey(value: string): value is AvatarKey {
  return (AVATAR_KEYS as readonly string[]).includes(value);
}

/** Avatar per una chiave qualsiasi (anche sconosciuta o vuota): ricade su quello di default. */
export function avatarByKey(key: string | null | undefined): Avatar {
  return AVATARS.find((a) => a.key === key) ?? (AVATARS.find((a) => a.key === DEFAULT_AVATAR) as Avatar);
}

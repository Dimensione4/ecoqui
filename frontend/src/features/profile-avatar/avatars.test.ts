import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AVATARS, AVATAR_KEYS, DEFAULT_AVATAR, avatarByKey, isAvatarKey } from './avatars';

// pnpm test gira dalla cartella frontend/
const publicFile = (src: string) => resolve(process.cwd(), 'public', src.replace(/^\//, ''));

describe('AVATARS', () => {
  it('contiene esattamente le 12 chiavi del contratto', () => {
    expect(AVATARS.map((a) => a.key)).toEqual([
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
    ]);
    expect(AVATAR_KEYS).toHaveLength(12);
  });

  it('ogni avatar ha i file a 128 e 64 px, leggeri', () => {
    for (const avatar of AVATARS) {
      for (const src of [avatar.src, avatar.srcSmall]) {
        expect(existsSync(publicFile(src)), src).toBe(true);
        expect(statSync(publicFile(src)).size, src).toBeLessThan(15 * 1024);
      }
      expect(avatar.label.length).toBeGreaterThan(2);
    }
  });

  it('avatarByKey ricade sul default per chiavi sconosciute', () => {
    expect(avatarByKey('fox').key).toBe('fox');
    expect(avatarByKey('boh').key).toBe(DEFAULT_AVATAR);
    expect(avatarByKey(null).key).toBe(DEFAULT_AVATAR);
    expect(isAvatarKey('owl')).toBe(true);
    expect(isAvatarKey('x')).toBe(false);
  });
});

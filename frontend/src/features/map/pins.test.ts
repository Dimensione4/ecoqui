import { describe, expect, it } from 'vitest';
import { AVATAR_KEYS, REPORT_STATUSES } from '@/lib/api/schemas';
import { avatarSrc } from './avatars';
import {
  parsePinImageId,
  pinIconExpression,
  pinImageId,
  pinOpacityExpression,
  pinSizeExpression,
  pinSortKeyExpression,
  pinStatusColor,
} from './pins';

describe('id delle immagini dei pin', () => {
  it('costruisce `pin-<avatar>-<stato>` con il suffisso -h se pericoloso', () => {
    expect(pinImageId({ avatar: 'fox', status: 'submitted', hazard: false })).toBe(
      'pin-fox-submitted',
    );
    expect(pinImageId({ avatar: 'deciduous_tree', status: 'in_progress', hazard: true })).toBe(
      'pin-deciduous_tree-in_progress-h',
    );
  });

  it('parse è l’inverso di pinImageId per ogni avatar × stato × pericolo', () => {
    for (const avatar of AVATAR_KEYS) {
      for (const status of REPORT_STATUSES) {
        for (const hazard of [false, true]) {
          const spec = { avatar, status, hazard };
          expect(parsePinImageId(pinImageId(spec))).toEqual(spec);
        }
      }
    }
  });

  it('rifiuta id che non sono pin validi', () => {
    for (const id of [
      'marker-1',
      'pin-',
      'pin-fox',
      'pin-unicorn-submitted',
      'pin-fox-boh',
      'pin-fox-submitted-x',
      'pin-fox-submitted-h-h',
    ]) {
      expect(parsePinImageId(id)).toBeNull();
    }
  });
});

describe('espressioni dei pin', () => {
  it('icon-image concatena avatar, stato e suffisso pericolo con ripieghi', () => {
    expect(pinIconExpression()).toEqual([
      'concat',
      'pin-',
      ['coalesce', ['get', 'avatar'], 'seedling'],
      '-',
      ['coalesce', ['get', 'status'], 'submitted'],
      ['case', ['==', ['get', 'hazard'], true], '-h', ''],
    ]);
  });

  it('il pin selezionato è più grande e sta sopra gli altri', () => {
    expect(JSON.stringify(pinSizeExpression('abc'))).toContain('"abc"');
    const none = pinSizeExpression(null) as unknown as unknown[];
    expect(none[0]).toBe('interpolate');
    expect(JSON.stringify(none)).not.toContain('"case"');
    expect(pinSortKeyExpression(null)).toBe(0);
    expect(pinSortKeyExpression('abc')).toEqual(['case', ['==', ['get', 'id'], 'abc'], 10, 0]);
  });

  it('attenua gli stati risolti o respinti', () => {
    expect(pinOpacityExpression()).toEqual([
      'match',
      ['get', 'status'],
      ['closed', 'rejected', 'cleaned'],
      0.6,
      1,
    ]);
  });

  it('i colori di stato vengono dai token', () => {
    expect(pinStatusColor('in_progress')).toBe('#b26a00');
    expect(pinStatusColor('cleaned')).toBe('#137333');
  });
});

describe('avatarSrc', () => {
  it('sceglie la versione a 64 o 128 px e ripiega su seedling', () => {
    expect(avatarSrc('owl')).toBe('/icons3d/avatars/owl-64.webp');
    expect(avatarSrc('owl', 128)).toBe('/icons3d/avatars/owl.webp');
    expect(avatarSrc('../x')).toBe('/icons3d/avatars/seedling-64.webp');
  });
});

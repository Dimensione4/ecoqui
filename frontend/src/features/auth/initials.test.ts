import { describe, expect, it } from 'vitest';
import { initialsOf } from './initials';

describe('iniziali del profilo', () => {
  it('dal nome', () => {
    expect(initialsOf('Dario Marco Bellini')).toBe('DM');
    expect(initialsOf('ada')).toBe('A');
    expect(initialsOf('  élodie  rossi ')).toBe('ÉR');
  });

  it("dall'email, senza il dominio", () => {
    expect(initialsOf('ada.lovelace@example.it')).toBe('AL');
  });

  it('senza nulla dà "?"', () => {
    expect(initialsOf(null)).toBe('?');
    expect(initialsOf('   ')).toBe('?');
  });
});

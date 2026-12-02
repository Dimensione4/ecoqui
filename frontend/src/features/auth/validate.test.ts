import { describe, expect, it } from 'vitest';
import { validateAuth } from './validate';

describe('validateAuth', () => {
  it('accetta un accesso valido', () => {
    expect(validateAuth('login', { name: '', email: 'a@b.it', password: 'x' })).toEqual({});
  });

  it('segnala campi vuoti ed email non valida', () => {
    expect(validateAuth('login', { name: '', email: '', password: '' })).toEqual({
      email: 'required',
      password: 'required',
    });
    expect(validateAuth('login', { name: '', email: 'non-una-email', password: 'x' })).toEqual({
      email: 'email',
    });
  });

  it('in registrazione servono il nome e una password di almeno 10 caratteri', () => {
    expect(validateAuth('register', { name: '', email: 'a@b.it', password: 'corta' })).toEqual({
      name: 'required',
      password: 'password',
    });
    expect(
      validateAuth('register', { name: 'Ada', email: 'a@b.it', password: '1234567890' }),
    ).toEqual({});
  });
});

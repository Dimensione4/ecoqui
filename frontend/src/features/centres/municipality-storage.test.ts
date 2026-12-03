import { describe, expect, it } from 'vitest';
import {
  MUNICIPALITY_STORAGE_KEY,
  clearMunicipality,
  loadMunicipality,
  parseStoredMunicipality,
  saveMunicipality,
} from './municipality-storage';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const throwing = {
  getItem: () => {
    throw new Error('negato');
  },
  setItem: () => {
    throw new Error('quota');
  },
  removeItem: () => {
    throw new Error('negato');
  },
};

describe('Comune ricordato su questo dispositivo', () => {
  it('salva e rilegge codice e nome', () => {
    const storage = fakeStorage();
    saveMunicipality({ code: '016026', name: 'Bariano' }, storage);
    expect(loadMunicipality(storage)).toEqual({ code: '016026', name: 'Bariano' });
    expect(storage.getItem(MUNICIPALITY_STORAGE_KEY)).toBe('{"code":"016026","name":"Bariano"}');
  });

  it('"Cambia" lo cancella', () => {
    const storage = fakeStorage();
    saveMunicipality({ code: '1', name: 'A' }, storage);
    clearMunicipality(storage);
    expect(loadMunicipality(storage)).toBeNull();
  });

  it('ignora valori rovinati o con forma sbagliata', () => {
    expect(parseStoredMunicipality(null)).toBeNull();
    expect(parseStoredMunicipality('non json')).toBeNull();
    expect(parseStoredMunicipality('{"code":1}')).toBeNull();
    expect(parseStoredMunicipality('{"code":"","name":"x"}')).toBeNull();
  });

  it('non va in errore se lo storage lancia eccezioni o manca', () => {
    expect(loadMunicipality(throwing)).toBeNull();
    expect(() => saveMunicipality({ code: '1', name: 'A' }, throwing)).not.toThrow();
    expect(() => clearMunicipality(throwing)).not.toThrow();
    expect(loadMunicipality(null)).toBeNull();
    expect(() => saveMunicipality({ code: '1', name: 'A' }, null)).not.toThrow();
  });
});

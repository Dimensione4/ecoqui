import { describe, expect, it } from 'vitest';
import {
  MAX_REFINE_MS,
  NO_FIX_TIMEOUT_MS,
  accuracyForSubmit,
  accuracyQuality,
  distanceM,
  isBetterFix,
  isSearchDone,
  pickBestFix,
  wasMovedByHand,
  type GpsFix,
} from './gps-fix';

const fix = (accuracyM: number, lat = 45.517): GpsFix => ({ point: { lat, lon: 9.7 }, accuracyM });

describe('scelta della migliore lettura GPS', () => {
  it('la prima lettura valida diventa la migliore', () => {
    expect(isBetterFix(null, fix(30))).toBe(true);
  });

  it('sostituisce solo con una precisione più bassa (a parità resta la prima)', () => {
    const first = fix(12);
    expect(pickBestFix(first, fix(8))?.accuracyM).toBe(8);
    expect(pickBestFix(first, fix(20))).toBe(first);
    expect(pickBestFix(first, fix(12, 45.6))).toBe(first);
  });

  it('ignora letture con precisione non valida', () => {
    expect(isBetterFix(null, fix(Number.NaN))).toBe(false);
    expect(isBetterFix(null, fix(-1))).toBe(false);
    expect(isBetterFix(fix(50), fix(Number.POSITIVE_INFINITY))).toBe(false);
  });
});

describe('fine della ricerca', () => {
  it('si ferma appena la precisione arriva a 5 m', () => {
    expect(isSearchDone(fix(5), 1_000)).toBe(true);
    expect(isSearchDone(fix(3), 0)).toBe(true);
  });

  it('con una precisione peggiore aspetta fino a 10 s', () => {
    expect(isSearchDone(fix(12), MAX_REFINE_MS - 1)).toBe(false);
    expect(isSearchDone(fix(12), MAX_REFINE_MS)).toBe(true);
  });

  it('senza letture aspetta più a lungo prima di arrendersi', () => {
    expect(isSearchDone(null, MAX_REFINE_MS)).toBe(false);
    expect(isSearchDone(null, NO_FIX_TIMEOUT_MS)).toBe(true);
  });
});

describe('qualità della precisione', () => {
  it('è buona fino a 10 m', () => {
    expect(accuracyQuality(4)).toBe('good');
    expect(accuracyQuality(10)).toBe('good');
    expect(accuracyQuality(10.1)).toBe('poor');
    expect(accuracyQuality(65)).toBe('poor');
  });
});

describe('posizionamento a mano', () => {
  const start = { lat: 45.517, lon: 9.7 };

  it('calcola le distanze in metri', () => {
    // 0.00001° di latitudine ≈ 1,11 m
    expect(distanceM(start, { lat: 45.51701, lon: 9.7 })).toBeCloseTo(1.11, 1);
    expect(distanceM(start, start)).toBe(0);
  });

  it('un centro rimasto fermo non è "a mano", uno spostato sì', () => {
    expect(wasMovedByHand(start, start)).toBe(false);
    expect(wasMovedByHand(start, { lat: 45.517002, lon: 9.7 })).toBe(false);
    expect(wasMovedByHand(start, { lat: 45.51701, lon: 9.7 })).toBe(true);
  });
});

describe('accuracy_m da inviare', () => {
  it('per il GPS è la precisione con un decimale', () => {
    expect(accuracyForSubmit({ source: 'gps', accuracyM: 4.26 })).toBe(4.3);
  });

  it('per la posizione messa a mano o senza precisione è null', () => {
    expect(accuracyForSubmit({ source: 'manual', accuracyM: 4 })).toBeNull();
    expect(accuracyForSubmit({ source: 'gps', accuracyM: null })).toBeNull();
    expect(accuracyForSubmit({ source: 'gps', accuracyM: Number.NaN })).toBeNull();
  });
});

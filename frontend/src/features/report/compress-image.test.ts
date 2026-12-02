import { describe, expect, it } from 'vitest';
import { MAX_SIDE, fitWithin } from './compress-image';

describe('fitWithin', () => {
  it('non tocca le immagini già abbastanza piccole', () => {
    expect(fitWithin(1200, 800)).toEqual({ width: 1200, height: 800 });
    expect(fitWithin(2048, 2048)).toEqual({ width: 2048, height: 2048 });
  });

  it('riduce il lato lungo a 2048 mantenendo le proporzioni (orizzontale)', () => {
    expect(fitWithin(4096, 3072)).toEqual({ width: MAX_SIDE, height: 1536 });
  });

  it('riduce il lato lungo a 2048 mantenendo le proporzioni (verticale)', () => {
    expect(fitWithin(3000, 6000)).toEqual({ width: 1024, height: 2048 });
  });

  it('non produce mai dimensioni nulle', () => {
    expect(fitWithin(100000, 1).height).toBeGreaterThanOrEqual(1);
  });
});

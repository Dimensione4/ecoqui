import { describe, expect, it } from 'vitest';
import { coarsen, formatCoordinates, openStreetMapUrl } from './geo';

describe('geo', () => {
  it('arrotonda a 3 decimali (~100 m) per la vista pubblica', () => {
    expect(coarsen({ lat: 45.512678, lon: 9.636649 })).toEqual({ lat: 45.513, lon: 9.637 });
  });

  it('formatta le coordinate con 3 decimali', () => {
    expect(formatCoordinates({ lat: 45.5, lon: 9.6 })).toBe('45.500, 9.600');
  });

  it('il link OpenStreetMap contiene solo la posizione data', () => {
    expect(openStreetMapUrl({ lat: 45.513, lon: 9.637 })).toBe(
      'https://www.openstreetmap.org/?mlat=45.513&mlon=9.637#map=16/45.513/9.637',
    );
  });
});

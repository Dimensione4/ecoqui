import type { Point } from '@/lib/api/schemas';

/** Arrotonda a `decimals` cifre (3 ≈ 100 m): è la sola precisione da mostrare pubblicamente. */
export function coarsen(point: Point, decimals = 3): Point {
  const f = 10 ** decimals;
  return { lat: Math.round(point.lat * f) / f, lon: Math.round(point.lon * f) / f };
}

export function formatCoordinates(point: Point, decimals = 3): string {
  return `${point.lat.toFixed(decimals)}, ${point.lon.toFixed(decimals)}`;
}

export function openStreetMapUrl(point: Point, zoom = 16): string {
  const { lat, lon } = point;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=${zoom}/${lat}/${lon}`;
}

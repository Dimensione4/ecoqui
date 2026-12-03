import type { Point } from '@/lib/api';

export type GeolocateError = 'denied' | 'unavailable';

/** Posizione una tantum (alta precisione non serve: basta il Comune). Rifiuta con "denied" o "unavailable". */
export function getCurrentPoint(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('unavailable' satisfies GeolocateError));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lon: position.coords.longitude }),
      (error) =>
        reject(
          new Error(
            (error.code === error.PERMISSION_DENIED
              ? 'denied'
              : 'unavailable') satisfies GeolocateError,
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

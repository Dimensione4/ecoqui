'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import {
  MAX_REFINE_MS,
  NO_FIX_TIMEOUT_MS,
  accuracyQuality,
  isSearchDone,
  pickBestFix,
  type GpsFix,
} from './gps-fix';
import type { LocationState } from './model';

export interface LocationCardProps {
  location: LocationState;
  onLocation: (location: LocationState) => void;
  onFix: () => void;
}

/**
 * Scheda posizione: chiede il GPS a questo passo (non prima), tiene la lettura più precisa per
 * qualche secondo (watchPosition) e permette di affinare il punto sulla mappa satellitare.
 */
export function LocationCard({ location, onLocation, onFix }: LocationCardProps) {
  const t = useTranslations('report.details.location');
  const onLocationRef = useRef(onLocation);
  useEffect(() => {
    onLocationRef.current = onLocation;
  });

  const status = location.status;
  useEffect(() => {
    if (status !== 'locating') return;
    let cancelled = false;
    let best: GpsFix | null = null;
    let watchId: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    const report = (next: LocationState) => {
      if (!cancelled) onLocationRef.current(next);
    };
    const stop = () => {
      cancelled = true;
      if (timer !== undefined) clearTimeout(timer);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
    const finish = () => {
      const result = best;
      stop();
      if (result) {
        onLocationRef.current({
          status: 'ready',
          point: result.point,
          accuracyM: result.accuracyM,
          source: 'gps',
        });
      } else {
        onLocationRef.current({ status: 'unavailable' });
      }
    };
    // Dopo MAX_REFINE_MS si chiude con la migliore lettura; senza letture si aspetta fino a NO_FIX_TIMEOUT_MS.
    const schedule = () => {
      const elapsed = Date.now() - startedAt;
      if (isSearchDone(best, elapsed)) return finish();
      const wait = (best ? MAX_REFINE_MS : NO_FIX_TIMEOUT_MS) - elapsed;
      timer = setTimeout(schedule, Math.max(50, wait));
    };

    if (!('geolocation' in navigator)) {
      const none = setTimeout(() => report({ status: 'unavailable' }), 0);
      return () => {
        cancelled = true;
        clearTimeout(none);
      };
    }

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (cancelled) return;
        const candidate: GpsFix = {
          point: { lat: position.coords.latitude, lon: position.coords.longitude },
          accuracyM: position.coords.accuracy,
        };
        const next = pickBestFix(best, candidate);
        const improved = next !== best;
        best = next;
        if (isSearchDone(best, Date.now() - startedAt)) return finish();
        if (improved && best) report({ status: 'locating', accuracyM: best.accuracyM });
      },
      (error) => {
        if (cancelled) return;
        if (error.code === error.PERMISSION_DENIED) {
          stop();
          onLocationRef.current({ status: 'denied' });
        } else if (best) {
          finish();
        }
        // Timeout o segnale assente senza letture: si continua ad aspettare fino al limite.
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
    timer = setTimeout(schedule, MAX_REFINE_MS);
    return stop;
  }, [status]);

  let message: string;
  let hint: string | null = null;
  let icon: 'gps_fixed' | 'gps_off' | 'edit_location_alt' | 'check_circle' | 'warning' = 'gps_off';
  let live: 'status' | undefined;
  switch (location.status) {
    case 'locating':
      message =
        location.accuracyM != null
          ? t('refining', { meters: Math.max(1, Math.round(location.accuracyM)) })
          : t('locating');
      icon = 'gps_fixed';
      live = 'status';
      break;
    case 'ready':
      if (location.source === 'manual') {
        message = t('manual');
        icon = 'edit_location_alt';
      } else if (location.accuracyM === null) {
        message = t('detected');
        icon = 'gps_fixed';
      } else if (accuracyQuality(location.accuracyM) === 'good') {
        message = t('accuracy', { meters: Math.max(1, Math.round(location.accuracyM)) });
        hint = t('qualityGood');
        icon = 'check_circle';
      } else {
        message = t('accuracy', { meters: Math.round(location.accuracyM) });
        hint = t('qualityPoor');
        icon = 'warning';
      }
      break;
    case 'denied':
      message = t('denied');
      break;
    case 'unavailable':
      message = t('unavailable');
      break;
  }

  const ok = location.status === 'ready';
  const poor = icon === 'warning';
  return (
    <Card as="section" level={2} aria-labelledby="location-title" className="flex flex-col gap-3">
      <h3 id="location-title" className="type-title-md text-on-surface">
        {t('title')}
      </h3>
      <div role={live} className="flex flex-col gap-1">
        <p className="flex items-start gap-2 type-body-lg text-on-surface">
          <Icon
            name={icon}
            className={poor ? 'text-error' : ok ? 'text-primary' : 'text-on-surface-variant'}
          />
          <span>{message}</span>
        </p>
        {hint ? <p className="pl-8 type-body-md text-on-surface-variant">{hint}</p> : null}
      </div>
      <Button variant="secondary" icon="edit_location_alt" onClick={onFix} className="self-start">
        {t('fix')}
      </Button>
    </Card>
  );
}

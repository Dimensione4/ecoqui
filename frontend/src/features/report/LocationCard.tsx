'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { PRECISE_ACCURACY_M, type LocationState } from './model';

export interface LocationCardProps {
  location: LocationState;
  onLocation: (location: LocationState) => void;
  onFix: () => void;
}

/** Scheda posizione: chiede il GPS una volta (a questo passo, non prima) e permette di correggere sulla mappa. */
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
    const report = (next: LocationState) => {
      if (!cancelled) onLocationRef.current(next);
    };

    if (!('geolocation' in navigator)) {
      const timer = setTimeout(() => report({ status: 'unavailable' }), 0);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    navigator.geolocation.getCurrentPosition(
      (position) =>
        report({
          status: 'ready',
          point: { lat: position.coords.latitude, lon: position.coords.longitude },
          accuracyM: position.coords.accuracy,
          source: 'gps',
        }),
      (error) =>
        report({ status: error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
    return () => {
      cancelled = true;
    };
  }, [status]);

  let message: string;
  let icon: 'lock' | 'gps_fixed' | 'gps_off' | 'edit_location_alt' = 'gps_off';
  let live: 'status' | undefined;
  switch (location.status) {
    case 'locating':
      message = t('locating');
      icon = 'gps_fixed';
      live = 'status';
      break;
    case 'ready':
      if (location.source === 'manual') {
        message = t('manual');
        icon = 'edit_location_alt';
      } else if (location.accuracyM !== null && location.accuracyM > PRECISE_ACCURACY_M) {
        message = t('approximate', { meters: Math.round(location.accuracyM) });
        icon = 'gps_fixed';
      } else {
        message = t('precise');
        icon = 'lock';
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
  return (
    <Card as="section" level={2} aria-labelledby="location-title" className="flex flex-col gap-3">
      <h3 id="location-title" className="type-title-md text-on-surface">
        {t('title')}
      </h3>
      <p role={live} className="flex items-start gap-2 type-body-lg text-on-surface">
        <Icon name={icon} className={ok ? 'text-primary' : 'text-on-surface-variant'} />
        <span>{message}</span>
      </p>
      <Button variant="secondary" icon="edit_location_alt" onClick={onFix} className="self-start">
        {t('fix')}
      </Button>
    </Card>
  );
}

'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';

function MapSkeleton() {
  const t = useTranslations('map');
  return (
    <div
      role="status"
      className="flex h-full w-full items-center justify-center bg-brand-mint-wash"
    >
      <p className="type-title-md text-primary">{t('loading')}</p>
    </div>
  );
}

/** MapLibre usa WebGL e `window`: si carica solo nel browser, a pezzi, senza pesare sul primo rendering. */
export const MapView = dynamic(() => import('./MapView').then((m) => m.MapView), {
  ssr: false,
  loading: () => <MapSkeleton />,
});

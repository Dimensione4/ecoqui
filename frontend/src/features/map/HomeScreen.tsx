'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { useRouter } from '@/i18n/navigation';
import type { Point } from '@/lib/api/schemas';
import { MAP_DEFAULTS } from '@/lib/config';
import { NearbyList } from './NearbyList';
import { MapView } from './MapViewLazy';
import { useNearbyReports } from './useNearbyReports';

/** Home: mappa a tutto schermo + pannello "Vicino a te" (che è anche l'alternativa accessibile alla mappa). */
export function HomeScreen() {
  const t = useTranslations('map.nearby');
  const router = useRouter();
  const [center, setCenter] = useState<Point>(MAP_DEFAULTS.center);
  const [expanded, setExpanded] = useState(false);
  const { reports, status, reload } = useNearbyReports(center);

  // Altezza esplicita: h-full (il main della shell è flex-1 di un genitore h-dvh) più un minimo,
  // così MapLibre non parte mai con un contenitore alto 0.
  return (
    <div className="relative h-full min-h-[20rem]">
      <MapView
        reports={reports}
        onMoveEnd={setCenter}
        onSelectReport={(id) => router.push(`/segnalazioni/${encodeURIComponent(id)}`)}
        bottomInset={expanded ? 'min(52dvh, 28rem)' : '6.5rem'}
      />
      <div className="absolute inset-x-0 bottom-0 z-20">
        <BottomSheet
          title={t('title')}
          summary={status === 'ready' ? t('count', { count: reports.length }) : undefined}
          expanded={expanded}
          onExpandedChange={setExpanded}
        >
          <NearbyList reports={reports} status={status} onRetry={reload} />
        </BottomSheet>
      </div>
    </div>
  );
}

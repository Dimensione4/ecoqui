'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import type { Point } from '@/lib/api/schemas';
import { MAP_DEFAULTS } from '@/lib/config';
import { FirstRunRedirect } from '@/features/welcome/FirstRunRedirect';
import { CategoryFilterBar } from './CategoryFilterBar';
import { NearbyList } from './NearbyList';
import { MapView } from './MapViewLazy';
import { ReportPreviewCard } from './ReportPreviewCard';
import { filterByCategory, type CategoryFilter } from './reports-view';
import { useNearbyReports } from './useNearbyReports';

/**
 * Home: mappa a tutto schermo, filtri per tipo di rifiuto, scheda della segnalazione scelta e
 * pannello "Vicino a te" (che è anche l'alternativa accessibile alla mappa).
 */
export function HomeScreen() {
  const t = useTranslations('map.nearby');
  const [center, setCenter] = useState<Point>(MAP_DEFAULTS.center);
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { reports, status, reload } = useNearbyReports(center);

  // Se la categoria scelta non c'è più nei dati (nuova zona), si torna a "tutte".
  const activeFilter =
    filter === 'all' || reports.some((r) => r.classification?.category === filter)
      ? filter
      : 'all';
  const visible = useMemo(() => filterByCategory(reports, activeFilter), [reports, activeFilter]);
  const selected = selectedId ? (visible.find((r) => r.id === selectedId) ?? null) : null;

  // Altezza esplicita: h-full (il main della shell è flex-1 di un genitore h-dvh) più un minimo,
  // così MapLibre non parte mai con un contenitore alto 0.
  return (
    <div className="relative h-full min-h-[20rem]">
      <FirstRunRedirect />
      <MapView
        reports={visible}
        onMoveEnd={setCenter}
        onSelectReport={setSelectedId}
        selectedId={selected?.id ?? null}
        bottomInset={selected ? 'min(46dvh, 20rem)' : expanded ? 'min(52dvh, 28rem)' : '6.5rem'}
      />
      <div className="pointer-events-none absolute inset-x-0 top-[4.75rem] z-10 flex justify-start pr-16 pl-3">
        <div className="pointer-events-auto max-w-full">
          <CategoryFilterBar reports={reports} value={activeFilter} onChange={setFilter} />
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 z-20">
        {selected ? (
          <ReportPreviewCard report={selected} onClose={() => setSelectedId(null)} />
        ) : (
          <BottomSheet
            title={t('title')}
            summary={status === 'ready' ? t('count', { count: visible.length }) : undefined}
            expanded={expanded}
            onExpandedChange={setExpanded}
          >
            <NearbyList reports={visible} status={status} onRetry={reload} />
          </BottomSheet>
        )}
      </div>
    </div>
  );
}

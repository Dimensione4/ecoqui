'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { Point } from '@/lib/api';
import { CentreCard } from './CentreCard';
import { useCollectionCentres } from './useCollectionCentres';

export const NEAREST_COUNT = 3;

/** "Dove portarlo": i 3 centri di raccolta più vicini a un punto, con stati di caricamento, vuoto ed errore. */
export function CentresList({ point, limit = NEAREST_COUNT }: { point: Point; limit?: number }) {
  const t = useTranslations('centres');
  const locale = useLocale();
  const { status, data, at, retry } = useCollectionCentres(point);

  if (status === 'loading' || status === 'idle') {
    return (
      <p role="status" className="type-body-md text-on-surface-variant">
        {t('loading')}
      </p>
    );
  }
  if (status === 'unavailable') {
    return <p className="type-body-md text-on-surface-variant">{t('unavailable')}</p>;
  }
  if (status === 'error' || !data || !at) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="type-body-md text-on-surface">{t('error')}</p>
        <Button variant="secondary" onClick={retry}>
          {t('retry')}
        </Button>
      </div>
    );
  }
  const nearest = [...data.centres].sort((a, b) => a.distance_m - b.distance_m).slice(0, limit);
  if (nearest.length === 0) {
    return <p className="type-body-md text-on-surface-variant">{t('empty')}</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {nearest.map((centre) => (
        <CentreCard key={centre.id} centre={centre} now={at} locale={locale} />
      ))}
    </ul>
  );
}

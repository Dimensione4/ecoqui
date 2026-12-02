'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';
import type { Report } from '@/lib/api/schemas';
import { wasteColors } from '@/lib/design/tokens';
import type { NearbyStatus } from './useNearbyReports';

export interface NearbyListProps {
  reports: readonly Report[];
  status: NearbyStatus;
  onRetry: () => void;
}

export function NearbyList({ reports, status, onRetry }: NearbyListProps) {
  const t = useTranslations();

  if (status === 'error' && reports.length === 0) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="type-body-lg text-on-surface">{t('map.nearby.loadError')}</p>
        <Button variant="secondary" icon="replay" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      </div>
    );
  }

  if (status === 'ready' && reports.length === 0) {
    return <p className="type-body-lg text-on-surface-variant">{t('map.nearby.empty')}</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {reports.map((report) => {
        const category = report.classification?.category ?? 'unknown';
        const categoryLabel = t(`categories.${category}`);
        const statusLabel = t(`status.${report.status}`);
        return (
          <li key={report.id}>
            <Link
              href={`/segnalazioni/${encodeURIComponent(report.id)}`}
              aria-label={t('map.nearby.openReport', {
                category: categoryLabel,
                status: statusLabel,
              })}
              className="glass-1 flex touch-target items-center gap-3 rounded-lg p-3"
            >
              <span
                aria-hidden="true"
                className="size-4 shrink-0 rounded-full border-2 border-white"
                style={{ backgroundColor: wasteColors[category] }}
              />
              <span className="flex-1">
                <span className="block type-title-md text-on-surface">{categoryLabel}</span>
                <span className="block type-body-md text-on-surface-variant">{statusLabel}</span>
              </span>
              <Icon name="chevron_right" className="text-on-surface-variant" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

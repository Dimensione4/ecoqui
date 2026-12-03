'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Link } from '@/i18n/navigation';
import type { Report } from '@/lib/api/schemas';
import { ReporterSignature } from './ReporterSignature';
import { statusColor } from './style';
import type { NearbyStatus } from './useNearbyReports';

export interface NearbyListProps {
  reports: readonly Report[];
  status: NearbyStatus;
  onRetry: () => void;
}

export function NearbyList({ reports, status, onRetry }: NearbyListProps) {
  const t = useTranslations();
  const locale = useLocale();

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
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="line-clamp-2 type-title-md text-on-surface">
                  {report.classification?.summary ?? categoryLabel}
                </span>
                <span className="flex items-center gap-1.5 type-body-md text-on-surface-variant">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: statusColor(report.status) }}
                  />
                  {categoryLabel} · {statusLabel}
                </span>
                <ReporterSignature
                  reporter={report.reporter}
                  submittedAt={report.submitted_at}
                  prefix={t('map.preview.signedBy')}
                  locale={locale}
                  size="sm"
                  as="span"
                />
              </span>
              <Icon name="chevron_right" className="text-on-surface-variant" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

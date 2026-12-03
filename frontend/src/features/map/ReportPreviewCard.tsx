'use client';

import { useTranslations } from 'next-intl';
import { buttonStyles } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Link } from '@/i18n/navigation';
import { resolveApiUrl } from '@/lib/api/reports';
import type { Report } from '@/lib/api/schemas';
import { publicConfig } from '@/lib/config';
import { openStreetMapUrl } from '@/lib/geo';
import { categoryOf, timeAgo } from './reports-view';

export interface ReportPreviewCardProps {
  report: Report;
  onClose: () => void;
}

/** Scheda della segnalazione scelta sulla mappa: dati veri, foto, indicazioni e link al dettaglio. */
export function ReportPreviewCard({ report, onClose }: ReportPreviewCardProps) {
  const t = useTranslations();
  const ago = timeAgo(report.submitted_at);
  const photo = report.photo_urls[0];
  const point = { lat: report.location.lat, lon: report.location.lon };
  return (
    <section
      aria-label={t('map.preview.label')}
      className="glass-3 flex flex-col gap-3 rounded-t-xl p-4 shadow-[0_-8px_32px_-8px_rgba(11,21,14,0.12)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {report.is_hazardous ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-error px-3 py-1 type-label-lg text-on-error">
              <Icon name="warning" size="1rem" />
              {t('map.preview.hazard')}
            </span>
          ) : null}
          <span className="rounded-full bg-secondary-container px-3 py-1 type-label-lg text-primary">
            {t(`status.${report.status}`)}
          </span>
        </div>
        <IconButton icon="close" label={t('common.close')} onClick={onClose} />
      </div>

      <div className="flex gap-3">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto utente servita dall'API
          <img
            src={resolveApiUrl(publicConfig.apiUrl, photo)}
            alt={t('reportDetail.photoAlt', { index: 1 })}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="size-24 shrink-0 rounded-lg object-cover"
          />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="type-title-md text-on-surface">
            {t(`categories.${categoryOf(report)}`)}
          </h3>
          {report.description ? (
            <p className="line-clamp-2 type-body-md text-on-surface-variant">
              {report.description}
            </p>
          ) : null}
          <p className="type-label-lg text-on-surface-variant">
            {t(`time.${ago.unit}`, { count: ago.value })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <a
          href={openStreetMapUrl(point)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonStyles({ variant: 'tonal', size: 'lg' })}
        >
          <Icon name="directions" />
          {t('map.preview.directions')}
        </a>
        <Link
          href={`/segnalazioni/${encodeURIComponent(report.id)}`}
          className={buttonStyles({ size: 'lg' })}
        >
          <Icon name="visibility" />
          {t('map.preview.open')}
        </Link>
      </div>
    </section>
  );
}

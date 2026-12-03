'use client';

import { useLocale, useTranslations } from 'next-intl';
import { buttonStyles } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Link } from '@/i18n/navigation';
import { resolveApiUrl } from '@/lib/api/reports';
import type { Report } from '@/lib/api/schemas';
import { publicConfig } from '@/lib/config';
import { wasteColors } from '@/lib/design/tokens';
import { openStreetMapUrl } from '@/lib/geo';
import { formatAccuracy } from '@/lib/relative-time';
import { ReporterSignature } from './ReporterSignature';
import { categoryOf } from './reports-view';
import { statusColor } from './style';

export interface ReportPreviewCardProps {
  report: Report;
  onClose: () => void;
}

/** Scheda della segnalazione scelta sulla mappa: dati veri, foto, indicazioni e link al dettaglio. */
export function ReportPreviewCard({ report, onClose }: ReportPreviewCardProps) {
  const t = useTranslations();
  const locale = useLocale();
  const category = categoryOf(report);
  const categoryLabel = t(`categories.${category}`);
  const accuracy = formatAccuracy(report.accuracy_m);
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
          <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-3 py-1 type-label-lg text-primary">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{ backgroundColor: statusColor(report.status) }}
            />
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
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h3 className="line-clamp-3 type-title-md text-on-surface">
            {report.classification?.summary ?? categoryLabel}
          </h3>
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-surface-container-high px-3 py-1 type-label-lg text-on-surface">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{ backgroundColor: wasteColors[category] }}
            />
            {categoryLabel}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <ReporterSignature
          reporter={report.reporter}
          submittedAt={report.submitted_at}
          prefix={t('map.preview.signedBy')}
          locale={locale}
        />
        {accuracy ? (
          <p className="type-label-lg text-on-surface-variant">
            {t('map.preview.accuracy', { value: accuracy })}
          </p>
        ) : null}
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

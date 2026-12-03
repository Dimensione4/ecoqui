'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@/components/ui/icon';
import type { CollectionCentre } from '@/lib/api';
import {
  directionsUrl,
  formatDistanceKm,
  formatVerifiedDate,
  safeHttpUrl,
  todayHours,
  weekSchedule,
} from './opening-hours';

export interface CentreCardProps {
  centre: CollectionCentre;
  /** Momento di riferimento per "oggi" (di solito quello della risposta dell'API). */
  now: Date;
  locale: string;
}

/** Scheda di un centro di raccolta: indirizzo, distanza, orari di oggi e della settimana, indicazioni, fonte. */
export function CentreCard({ centre, now, locale }: CentreCardProps) {
  const t = useTranslations('centres');
  const hasHours = centre.opening_hours.length > 0;
  const today = todayHours(centre.opening_hours, now);
  const verified = formatVerifiedDate(centre.verified_on);
  const sourceUrl = safeHttpUrl(centre.source.url);
  const sourceLabel = verified
    ? t('sourceVerified', { name: centre.source.name, date: verified })
    : t('source', { name: centre.source.name });

  return (
    <li className="flex flex-col gap-2 rounded-md bg-surface-container-low p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="type-title-md text-on-surface">{centre.name}</h3>
        <span
          className={
            centre.open_now
              ? 'inline-flex items-center gap-1 rounded-full bg-secondary-container px-3 py-1 type-label-lg text-primary'
              : 'inline-flex items-center gap-1 rounded-full bg-surface-container-high px-3 py-1 type-label-lg text-on-surface-variant'
          }
        >
          <Icon name={centre.open_now ? 'check_circle' : 'schedule'} size="1rem" />
          {centre.open_now ? t('openNow') : t('closed')}
        </span>
      </div>

      <p className="type-body-md text-on-surface-variant">
        {[centre.address, t('distance', { distance: formatDistanceKm(centre.distance_m, locale) })]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {hasHours ? (
        <>
          <p className="type-body-lg text-on-surface">
            {today ? t('today', { hours: today }) : t('todayClosed')}
          </p>
          <details className="group">
            <summary className="inline-flex min-h-12 cursor-pointer items-center gap-1 type-label-lg text-primary">
              {t('weekly')}
              <Icon name="expand_more" size="1.25rem" className="group-open:rotate-180" />
            </summary>
            <ul className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 type-body-md text-on-surface">
              {weekSchedule(centre.opening_hours).map(({ weekday, text }) => (
                <li key={weekday} className="contents">
                  <span className="text-on-surface-variant">{t(`weekdays.${weekday}`)}</span>
                  <span>{text ?? t('closedDay')}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : centre.opening_hours_raw ? (
        <p className="type-body-md text-on-surface">
          {t('hoursRaw', { hours: centre.opening_hours_raw })}
        </p>
      ) : (
        <p className="type-body-md text-on-surface-variant">{t('hoursUnknown')}</p>
      )}

      <a
        href={directionsUrl(centre.location)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('directionsAria', { name: centre.name })}
        className="inline-flex min-h-12 items-center gap-1 self-start type-title-md text-primary underline"
      >
        <Icon name="directions" size="1.25rem" />
        {t('directions')}
      </a>

      <p className="type-label-lg text-on-surface-variant">
        {sourceUrl ? (
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
            {sourceLabel}
          </a>
        ) : (
          sourceLabel
        )}
      </p>
    </li>
  );
}

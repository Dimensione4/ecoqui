'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ComingSoon } from '@/components/ui/coming-soon';
import { Icon } from '@/components/ui/icon';
import { StatTile } from '@/components/ui/stat-tile';
import { useAuthUser } from '@/features/auth/useAuthUser';
import {
  categoryOf,
  filterQueue,
  priorityQueue,
  summarize,
  timeAgo,
  type QueueFilter,
} from '@/features/map/reports-view';
import { useNearbyReports } from '@/features/map/useNearbyReports';
import { Link } from '@/i18n/navigation';
import { MAP_DEFAULTS } from '@/lib/config';
import { municipalityAccess } from '@/lib/auth/roles';
import { isAuthConfigured } from '@/lib/auth/session';

const RADIUS_M = 25_000;
const LIMIT = 200;
const FILTERS: readonly QueueFilter[] = ['all', 'hazardous', 'toVerify'];

/**
 * Dashboard del Comune. La guardia qui è solo UX (mostrare o nascondere la pagina): i permessi
 * veri sono nel backend, che rifiuta le azioni a chi non ha il ruolo.
 */
export function MunicipalityDashboard() {
  const t = useTranslations('municipality');
  const user = useAuthUser();
  const access = municipalityAccess(user !== null, user?.roles ?? []);

  if (access === 'signin') {
    return (
      <Card level={2} className="flex flex-col gap-4 p-6">
        <h2 className="type-headline-sm text-on-surface">{t('guard.signinTitle')}</h2>
        <p className="type-body-lg text-on-surface-variant">
          {isAuthConfigured ? t('guard.signinBody') : t('guard.notConfigured')}
        </p>
        {isAuthConfigured ? (
          <Link
            href={{ pathname: '/accedi', query: { returnTo: '/comune' } }}
            className={buttonStyles({ size: 'lg' })}
          >
            {t('guard.signin')}
          </Link>
        ) : null}
      </Card>
    );
  }
  if (access === 'forbidden') {
    return (
      <Card level={2} className="flex flex-col gap-4 p-6">
        <h2 role="alert" className="type-headline-sm text-on-surface">
          {t('guard.forbiddenTitle')}
        </h2>
        <p className="type-body-lg text-on-surface-variant">{t('guard.forbiddenBody')}</p>
        <Link href="/" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
          {t('guard.backToMap')}
        </Link>
      </Card>
    );
  }
  return <Operations />;
}

function Operations() {
  const t = useTranslations('municipality');
  const common = useTranslations();
  const [filter, setFilter] = useState<QueueFilter>('all');
  const { reports, status, reload } = useNearbyReports(MAP_DEFAULTS.center, RADIUS_M, 0, LIMIT);
  const summary = summarize(reports);
  const queue = priorityQueue(reports);
  const shown = filterQueue(queue, filter);
  const ready = status === 'ready';

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="kpi-title" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="kpi-title" className="type-headline-sm text-on-surface">
            {t('kpi.title')}
          </h2>
          <Button variant="tonal" icon="replay" onClick={reload}>
            {t('kpi.refresh')}
          </Button>
        </div>
        {status === 'error' ? (
          <p role="alert" className="type-body-lg text-error">
            {common('map.nearby.loadError')}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <StatTile
            label={t('kpi.open')}
            value={ready ? summary.open : null}
            icon="warning"
            tone="error"
            hint={ready ? t('kpi.radius', { radius: RADIUS_M / 1000 }) : undefined}
          />
          <StatTile
            label={t('kpi.toVerify')}
            value={ready ? summary.toVerify : null}
            icon="hourglass_empty"
            tone="info"
          />
          <StatTile
            label={t('kpi.inProgress')}
            value={ready ? summary.inProgress : null}
            icon="engineering"
          />
          <StatTile
            label={t('kpi.cleaned')}
            value={ready ? summary.cleaned : null}
            icon="task_alt"
          />
        </div>
        {ready && reports.length >= LIMIT ? (
          <p className="type-body-md text-on-surface-variant">{t('kpi.limited', { limit: LIMIT })}</p>
        ) : null}
      </section>

      <section aria-labelledby="queue-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="queue-title" className="type-headline-sm text-on-surface">
            {t('queue.title')}
          </h2>
          {ready ? (
            <span className="type-label-lg text-on-surface-variant">
              {t('queue.count', { count: queue.length })}
            </span>
          ) : null}
        </div>
        <fieldset className="glass-2 flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
          <legend className="sr-only">{t('queue.filters')}</legend>
          {FILTERS.map((value) => (
            <Chip
              key={value}
              variant="segment"
              name="queue-filter"
              value={value}
              className="flex-none"
              label={t(`queue.filter.${value}`, {
                count: filterQueue(queue, value).length,
              })}
              checked={filter === value}
              onChange={() => setFilter(value)}
            />
          ))}
        </fieldset>

        {status === 'loading' ? (
          <p role="status" className="type-body-lg text-on-surface-variant">
            {common('common.loading')}
          </p>
        ) : null}
        {ready && shown.length === 0 ? (
          <p className="type-body-lg text-on-surface-variant">{t('queue.empty')}</p>
        ) : null}
        <ul className="flex flex-col gap-3">
          {shown.map((report) => {
            const ago = timeAgo(report.submitted_at);
            return (
              <li key={report.id}>
                <Card level={2} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {report.is_hazardous ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-3 py-1 type-label-lg text-on-error-container">
                        <Icon name="warning" size="1rem" />
                        {t('queue.critical')}
                      </span>
                    ) : null}
                    <span className="rounded-full bg-secondary-container px-3 py-1 type-label-lg text-primary">
                      {common(`status.${report.status}`)}
                    </span>
                    <span className="type-label-lg text-on-surface-variant">
                      {common(`time.${ago.unit}`, { count: ago.value })}
                    </span>
                    <span className="ml-auto type-label-lg text-on-surface-variant">
                      #{report.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>
                  <h3 className="type-title-md text-on-surface">
                    {common(`categories.${categoryOf(report)}`)}
                  </h3>
                  {report.description ? (
                    <p className="line-clamp-2 type-body-md text-on-surface-variant">
                      {report.description}
                    </p>
                  ) : null}
                  <Link
                    href={`/segnalazioni/${encodeURIComponent(report.id)}`}
                    className={buttonStyles({ size: 'lg', fullWidth: true })}
                  >
                    {t('queue.open')}
                  </Link>
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="soon-title" className="flex flex-col gap-3">
        <h2 id="soon-title" className="type-headline-sm text-on-surface">
          {t('soon.title')}
        </h2>
        <ComingSoon icon="timer" title={t('soon.response.title')} badge={t('soon.badge')}>
          {t('soon.response.body')}
        </ComingSoon>
        <ComingSoon icon="route" title={t('soon.routes.title')} badge={t('soon.badge')}>
          {t('soon.routes.body')}
        </ComingSoon>
        <ComingSoon icon="local_shipping" title={t('soon.fleet.title')} badge={t('soon.badge')}>
          {t('soon.fleet.body')}
        </ComingSoon>
        <ComingSoon icon="download" title={t('soon.export.title')} badge={t('soon.badge')}>
          {t('soon.export.body')}
        </ComingSoon>
      </section>
    </div>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ComingSoon } from '@/components/ui/coming-soon';
import { Icon } from '@/components/ui/icon';
import { Icon3D } from '@/components/ui/icon3d';
import { CATEGORY_ICON_3D } from '@/components/ui/icon3d-map';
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
import { useNearbyReports, type NearbyStatus } from '@/features/map/useNearbyReports';
import type { Report } from '@/lib/api/schemas';
import { generateDemoReports, type DemoScenario } from './demo-data';
import {
  CategoryBars,
  ResponseTimeCard,
  RouteCard,
  SimBadge,
  SimulationControls,
  TrendChart,
} from './SimulationPanels';
import { useSimulation } from './simulation-store';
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
  // Solo nella build del workflow "Screenshot" (mai in produzione): mostra la dashboard senza accesso, per fotografarla.
  // La guardia qui è comunque solo UX: i permessi veri sono nel backend.
  if (process.env.NEXT_PUBLIC_REVIEW_PREVIEW === '1') return <Operations />;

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

/**
 * Con la modalità simulazione accesa i dati veri non vengono nemmeno richiesti: i due rami sono
 * componenti diversi, così l'hook di rete esiste solo in quello "live".
 */
function Operations() {
  const simulation = useSimulation();
  return (
    <div className="flex flex-col gap-8">
      <SimulationControls
        on={simulation.on}
        scenario={simulation.scenario}
        onToggle={simulation.setOn}
        onScenario={simulation.setScenario}
      />
      {simulation.on ? (
        <DemoBoard scenario={simulation.scenario} now={simulation.since} />
      ) : (
        <LiveBoard />
      )}
    </div>
  );
}

function LiveBoard() {
  const { reports, status, reload } = useNearbyReports(MAP_DEFAULTS.center, RADIUS_M, 0, LIMIT);
  return <Board reports={reports} status={status} reload={reload} />;
}

function DemoBoard({ scenario, now }: { scenario: DemoScenario; now: number }) {
  const reports = useMemo(() => generateDemoReports(scenario, now), [scenario, now]);
  return <Board reports={reports} status="ready" simulatedAt={now} />;
}

interface BoardProps {
  reports: readonly Report[];
  status: NearbyStatus;
  reload?: () => void;
  /** Presente solo in simulazione: istante usato come "adesso" dei dati dimostrativi. */
  simulatedAt?: number;
}

function Board({ reports, status, reload, simulatedAt }: BoardProps) {
  const t = useTranslations('municipality');
  const common = useTranslations();
  const [filter, setFilter] = useState<QueueFilter>('all');
  const simulated = simulatedAt !== undefined;
  const summary = summarize(reports);
  const queue = priorityQueue(reports);
  const shown = filterQueue(queue, filter);
  const ready = status === 'ready';
  const now = simulatedAt ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="kpi-title" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="kpi-title" className="flex items-center gap-2 type-headline-sm text-on-surface">
            <Icon3D name="chart" size={36} />
            {t('kpi.title')}
          </h2>
          {reload ? (
            <Button variant="tonal" icon="replay" onClick={reload}>
              {t('kpi.refresh')}
            </Button>
          ) : null}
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
            illustration="warning"
            tone="error"
            hint={ready ? t('kpi.radius', { radius: RADIUS_M / 1000 }) : undefined}
          />
          <StatTile
            label={t('kpi.toVerify')}
            value={ready ? summary.toVerify : null}
            icon="hourglass_empty"
            illustration="waiting"
            tone="info"
          />
          <StatTile
            label={t('kpi.inProgress')}
            value={ready ? summary.inProgress : null}
            icon="engineering"
            illustration="cleanup"
          />
          <StatTile
            label={t('kpi.cleaned')}
            value={ready ? summary.cleaned : null}
            icon="task_alt"
            illustration="verified"
          />
        </div>
        {ready && !simulated && reports.length >= LIMIT ? (
          <p className="type-body-md text-on-surface-variant">{t('kpi.limited', { limit: LIMIT })}</p>
        ) : null}
      </section>

      {simulated ? (
        <section className="flex flex-col gap-3">
          <TrendChart reports={reports} now={now} />
          <CategoryBars reports={reports} />
        </section>
      ) : null}

      <section aria-labelledby="queue-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="queue-title" className="flex items-center gap-2 type-headline-sm text-on-surface">
            <Icon3D name="clipboard" size={36} />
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
            const ago = timeAgo(report.submitted_at, simulated ? now : undefined);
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
                  <h3 className="flex items-center gap-2 type-title-md text-on-surface">
                    <Icon3D name={CATEGORY_ICON_3D[categoryOf(report)]} size={40} />
                    {common(`categories.${categoryOf(report)}`)}
                  </h3>
                  {report.description ? (
                    <p className="line-clamp-2 type-body-md text-on-surface-variant">
                      {report.description}
                    </p>
                  ) : null}
                  {simulated ? (
                    <p className="flex items-center gap-2 type-body-md text-on-surface-variant">
                      <SimBadge />
                      {t('sim.demoReport')}
                    </p>
                  ) : (
                    <Link
                      href={`/segnalazioni/${encodeURIComponent(report.id)}`}
                      className={buttonStyles({ size: 'lg', fullWidth: true })}
                    >
                      {t('queue.open')}
                    </Link>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="soon-title" className="flex flex-col gap-3">
        <h2 id="soon-title" className="flex items-center gap-2 type-headline-sm text-on-surface">
          <Icon3D name="seedling" size={36} />
          {simulated ? t('sim.preview.title') : t('soon.title')}
        </h2>
        {simulated ? (
          <>
            <p className="type-body-md text-on-surface-variant">{t('sim.preview.lead')}</p>
            <ResponseTimeCard reports={reports} />
            <RouteCard reports={reports} />
          </>
        ) : (
          <>
            <ComingSoon
              icon="timer"
              illustration="timer"
              title={t('soon.response.title')}
              badge={t('soon.badge')}
            >
              {t('soon.response.body')}
            </ComingSoon>
            <ComingSoon
              icon="route"
              illustration="route"
              title={t('soon.routes.title')}
              badge={t('soon.badge')}
            >
              {t('soon.routes.body')}
            </ComingSoon>
          </>
        )}
        <ComingSoon
          icon="local_shipping"
          illustration="megaphone"
          title={t('soon.fleet.title')}
          badge={t('soon.badge')}
        >
          {t('soon.fleet.body')}
        </ComingSoon>
        <ComingSoon
          icon="download"
          illustration="clipboard"
          title={t('soon.export.title')}
          badge={t('soon.badge')}
        >
          {t('soon.export.body')}
        </ComingSoon>
      </section>
    </div>
  );
}

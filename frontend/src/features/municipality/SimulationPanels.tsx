'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon3D } from '@/components/ui/icon3d';
import { CATEGORY_ICON_3D } from '@/components/ui/icon3d-map';
import { Toggle } from '@/components/ui/toggle';
import { categoryOf } from '@/features/map/reports-view';
import type { Report } from '@/lib/api/schemas';
import {
  DEMO_CENTER,
  DEMO_DAYS,
  DEMO_SCENARIOS,
  dailyCounts,
  openByCategory,
  responseTime,
  visitingOrder,
  type DemoScenario,
} from './demo-data';

export interface SimulationControlsProps {
  on: boolean;
  scenario: DemoScenario;
  onToggle: (on: boolean) => void;
  onScenario: (scenario: DemoScenario) => void;
}

/** Interruttore della modalità simulazione, banner "dati simulati" e scelta dello scenario. */
export function SimulationControls({ on, scenario, onToggle, onScenario }: SimulationControlsProps) {
  const t = useTranslations('municipality.sim');
  return (
    <section aria-label={t('toggle')} className="flex flex-col gap-3">
      <Card level={2} shape="square" className="flex flex-col gap-3">
        <Toggle
          label={t('toggle')}
          hint={t('toggleHint')}
          checked={on}
          onChange={(event) => onToggle(event.target.checked)}
        />
        {on ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 type-label-lg text-on-surface-variant">{t('scenarioLegend')}</legend>
            <div className="glass-2 flex max-w-full gap-1 overflow-x-auto rounded-sm p-1">
              {DEMO_SCENARIOS.map((value) => (
                <Chip
                  key={value}
                  variant="segment"
                  shape="square"
                  name="sim-scenario"
                  value={value}
                  className="flex-none"
                  label={t(`scenario.${value}`)}
                  checked={scenario === value}
                  onChange={() => onScenario(value)}
                />
              ))}
            </div>
          </fieldset>
        ) : null}
      </Card>
      {on ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-sm border-2 border-dashed border-tertiary bg-tertiary-container p-4 text-on-tertiary-container"
        >
          <Icon3D name="sparkles" size={40} />
          <div className="flex flex-col gap-1">
            <p className="type-title-md font-bold">{t('banner')}</p>
            <p className="type-body-md">{t('bannerHint', { scenario: t(`scenario.${scenario}`) })}</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Distintivo "Simulato" per le schede che mostrano dati di esempio. */
export function SimBadge() {
  const t = useTranslations('municipality.sim');
  return (
    <span className="rounded-full bg-tertiary-container px-3 py-1 type-label-lg text-on-tertiary-container">
      {t('badge')}
    </span>
  );
}

/** Grafico a barre (SVG puro) delle segnalazioni ricevute per giorno. */
export function TrendChart({ reports, now }: { reports: readonly Report[]; now: number }) {
  const t = useTranslations('municipality.sim.trend');
  const counts = dailyCounts(reports, now, DEMO_DAYS);
  const max = Math.max(1, ...counts);
  const total = counts.reduce((a, b) => a + b, 0);
  const BAR = 8;
  const GAP = 2;
  const H = 72;
  const width = counts.length * (BAR + GAP) - GAP;
  return (
    <Card level={2} shape="square" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="type-title-md text-on-surface">{t('title')}</h3>
        <SimBadge />
      </div>
      <svg
        viewBox={`0 0 ${width} ${H}`}
        role="img"
        aria-label={t('alt', { total, max: Math.max(...counts) })}
        className="h-24 w-full text-primary"
        preserveAspectRatio="none"
      >
        {counts.map((count, i) => {
          const h = count === 0 ? 1 : Math.max(3, (count / max) * (H - 2));
          const last = i === counts.length - 1;
          return (
            <rect
              key={i}
              x={i * (BAR + GAP)}
              y={H - h}
              width={BAR}
              height={h}
              rx={1}
              fill="currentColor"
              opacity={last ? 1 : count === 0 ? 0.25 : 0.6}
            />
          );
        })}
      </svg>
      <div className="flex justify-between type-label-lg text-on-surface-variant">
        <span>{t('from')}</span>
        <span>{t('to')}</span>
      </div>
    </Card>
  );
}

/** Barre orizzontali (CSS) delle segnalazioni aperte per tipo di rifiuto, con illustrazione 3D. */
export function CategoryBars({ reports }: { reports: readonly Report[] }) {
  const t = useTranslations('municipality.sim.categories');
  const names = useTranslations('categories');
  const rows = openByCategory(reports);
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <Card level={2} shape="square" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="type-title-md text-on-surface">{t('title')}</h3>
        <SimBadge />
      </div>
      {rows.length === 0 ? (
        <p className="type-body-md text-on-surface-variant">{t('empty')}</p>
      ) : (
        <ul aria-label={t('alt')} className="flex flex-col gap-2">
          {rows.map(([category, count]) => (
            <li key={category} className="grid grid-cols-[2rem_1fr_auto] items-center gap-3">
              <Icon3D name={CATEGORY_ICON_3D[category]} size={32} />
              <div className="flex flex-col gap-1">
                <span className="type-label-lg text-on-surface">{names(category)}</span>
                <span aria-hidden="true" className="block h-2 rounded-xs bg-surface-container-highest">
                  <span
                    className="block h-full rounded-xs bg-primary"
                    style={{ width: `${Math.round((count / max) * 100)}%` }}
                  />
                </span>
              </div>
              <span className="type-title-md text-on-surface">{count}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Tempo medio di risposta, dai dati simulati. */
export function ResponseTimeCard({ reports }: { reports: readonly Report[] }) {
  const t = useTranslations('municipality.sim.response');
  const format = useFormatter();
  const { averageHours, within48h, sample } = responseTime(reports);
  const value =
    averageHours === null
      ? null
      : averageHours < 48
        ? t('hours', { count: Math.round(averageHours) })
        : t('days', { count: format.number(averageHours / 24, { maximumFractionDigits: 1 }) });
  return (
    <Card as="section" level={2} shape="square" className="flex items-start gap-4">
      <Icon3D name="timer" size={56} />
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="type-title-md text-on-surface">{t('title')}</h3>
          <SimBadge />
        </div>
        {value === null ? (
          <p className="type-body-md text-on-surface-variant">{t('none')}</p>
        ) : (
          <>
            <p className="type-headline-lg-mobile text-primary">{value}</p>
            <p className="type-body-md text-on-surface-variant">{t('body', { count: sample })}</p>
            {within48h !== null ? (
              <p className="type-label-lg text-on-surface">
                {t('within', { percent: format.number(within48h, { style: 'percent' }) })}
              </p>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}

/** Giro di raccolta: schema SVG e tappe in ordine (vicino più vicino dal municipio). */
export function RouteCard({ reports }: { reports: readonly Report[] }) {
  const t = useTranslations('municipality.sim.route');
  const names = useTranslations('categories');
  const format = useFormatter();
  const route = visitingOrder(reports, DEMO_CENTER, 6);

  const W = 300;
  const H = 170;
  const PAD = 18;
  const points = [DEMO_CENTER, ...route.stops.map((s) => s.report.location)];
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  // Stessa scala sui due assi (a 45° N un grado di longitudine è ~0,7 di uno di latitudine).
  const kx = Math.cos((DEMO_CENTER.lat * Math.PI) / 180);
  const spanX = Math.max(1e-6, (maxLon - minLon) * kx);
  const spanY = Math.max(1e-6, maxLat - minLat);
  const scale = Math.min((W - 2 * PAD) / spanX, (H - 2 * PAD) / spanY);
  const project = (p: { lat: number; lon: number }) => ({
    x: W / 2 + ((p.lon - (minLon + maxLon) / 2) * kx) * scale,
    y: H / 2 - (p.lat - (minLat + maxLat) / 2) * scale,
  });
  const xy = points.map(project);

  return (
    <Card as="section" level={2} shape="square" className="flex flex-col gap-3">
      <div className="flex items-start gap-4">
        <Icon3D name="route" size={56} />
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="type-title-md text-on-surface">{t('title')}</h3>
            <SimBadge />
          </div>
          {route.stops.length > 0 ? (
            <p className="type-body-md text-on-surface-variant">
              {t('body', {
                count: route.stops.length,
                km: format.number(route.totalM / 1000, { maximumFractionDigits: 1 }),
              })}
            </p>
          ) : (
            <p className="type-body-md text-on-surface-variant">{t('empty')}</p>
          )}
        </div>
      </div>
      {route.stops.length > 0 ? (
        <>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={t('mapAlt')}
            className="w-full rounded-xs bg-surface-container-low"
          >
            <polyline
              points={xy.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinejoin="round"
            />
            <rect x={xy[0]!.x - 7} y={xy[0]!.y - 7} width="14" height="14" rx="2" fill="var(--color-on-surface)" />
            {xy.slice(1).map((p, i) => (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r="9" fill="var(--color-primary)" />
                <text
                  x={p.x}
                  y={p.y + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--color-on-primary)"
                >
                  {i + 1}
                </text>
              </g>
            ))}
          </svg>
          <ol className="flex flex-col gap-2">
            {route.stops.map((stop, index) => {
              const category = categoryOf(stop.report);
              return (
                <li key={stop.report.id} className="grid grid-cols-[1.5rem_2rem_1fr] items-center gap-3">
                  <span className="type-title-md text-primary">{index + 1}</span>
                  <Icon3D name={CATEGORY_ICON_3D[category]} size={32} />
                  <span className="flex flex-col">
                    <span className="type-label-lg text-on-surface">{names(category)}</span>
                    <span className="type-body-md text-on-surface-variant">
                      {t(index === 0 ? 'legStart' : 'leg', {
                        meters: format.number(Math.round(stop.legM)),
                      })}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
    </Card>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ComingSoon } from '@/components/ui/coming-soon';
import { Icon } from '@/components/ui/icon';
import { Icon3D, type Icon3DName } from '@/components/ui/icon3d';
import { Link } from '@/i18n/navigation';
import { MAP_DEFAULTS } from '@/lib/config';
import { categoryOf, summarize, timeAgo } from '@/features/map/reports-view';
import { useNearbyReports } from '@/features/map/useNearbyReports';

/** Raggio dell'Hub: i Comuni vicini a Bariano. */
const HUB_RADIUS_M = 10_000;

const QUICK: ReadonlyArray<{ key: 'report' | 'map'; illustration: Icon3DName; href: '/segnala' | '/' }> = [
  { key: 'report', illustration: 'camera', href: '/segnala' },
  { key: 'map', illustration: 'map', href: '/' },
];

/**
 * Hub volontari: numeri veri dalle segnalazioni vicine e l'elenco di quelle da ripulire.
 * Eventi, EcoKarma, badge e classifiche non esistono ancora nel backend: sono "In arrivo".
 */
export function VolunteerHub() {
  const t = useTranslations('activity');
  const common = useTranslations();
  const { reports, status, reload } = useNearbyReports(
    MAP_DEFAULTS.center,
    HUB_RADIUS_M,
    0,
    100,
  );
  const summary = summarize(reports);
  const toClean = reports.filter((r) => r.status === 'verified' || r.status === 'in_progress');

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-labelledby="impact-title"
        className="flex flex-col gap-3 rounded-lg bg-primary p-5 text-on-primary"
      >
        <p className="type-label-lg tracking-wide uppercase opacity-90">{t('impact.eyebrow')}</p>
        <h2 id="impact-title" className="type-headline-md">
          {status === 'ready'
            ? t('impact.title', { count: summary.cleaned })
            : t('impact.titleLoading')}
        </h2>
        {status === 'ready' ? (
          <p className="type-body-lg opacity-90">
            {t('impact.body', { open: summary.open, radius: HUB_RADIUS_M / 1000 })}
          </p>
        ) : null}
      </section>

      <section aria-labelledby="quick-title" className="flex flex-col gap-3">
        <h2 id="quick-title" className="type-headline-sm text-on-surface">
          {t('quick.title')}
        </h2>
        <ul className="grid grid-cols-2 gap-3">
          {QUICK.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="glass-1 flex min-h-24 touch-target flex-col items-center justify-center gap-2 rounded-lg p-3 text-center type-label-lg text-on-surface"
              >
                <Icon3D name={item.illustration} size={48} />
                {t(`quick.${item.key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="todo-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="todo-title" className="type-headline-sm text-on-surface">
            {t('toClean.title')}
          </h2>
          {status === 'ready' ? (
            <span className="type-label-lg text-primary">{t('toClean.count', { count: toClean.length })}</span>
          ) : null}
        </div>
        {status === 'error' ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="type-body-lg text-on-surface">{common('map.nearby.loadError')}</p>
            <Button variant="secondary" icon="replay" onClick={reload}>
              {common('common.retry')}
            </Button>
          </div>
        ) : status === 'loading' ? (
          <p role="status" className="type-body-lg text-on-surface-variant">
            {common('common.loading')}
          </p>
        ) : toClean.length === 0 ? (
          <p className="type-body-lg text-on-surface-variant">{t('toClean.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {toClean.map((report) => {
              const ago = timeAgo(report.submitted_at);
              return (
                <li key={report.id}>
                  <Card level={2} className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {report.is_hazardous ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-error px-3 py-1 type-label-lg text-on-error">
                          <Icon name="warning" size="1rem" />
                          {common('map.preview.hazard')}
                        </span>
                      ) : null}
                      <span className="rounded-full bg-secondary-container px-3 py-1 type-label-lg text-primary">
                        {common(`status.${report.status}`)}
                      </span>
                    </div>
                    <h3 className="type-title-md text-on-surface">
                      {common(`categories.${categoryOf(report)}`)}
                    </h3>
                    <p className="type-label-lg text-on-surface-variant">
                      {common(`time.${ago.unit}`, { count: ago.value })}
                    </p>
                    <Link
                      href={`/segnalazioni/${encodeURIComponent(report.id)}`}
                      className={buttonStyles({ size: 'lg', fullWidth: true })}
                    >
                      {t('toClean.open')}
                    </Link>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="soon-title" className="flex flex-col gap-3">
        <h2 id="soon-title" className="type-headline-sm text-on-surface">
          {t('soon.title')}
        </h2>
        <ComingSoon icon="event" illustration="clipboard" title={t('soon.events.title')} badge={t('soon.badge')}>
          {t('soon.events.body')}
        </ComingSoon>
        <ComingSoon icon="military_tech" illustration="seedling" title={t('soon.karma.title')} badge={t('soon.badge')}>
          {t('soon.karma.body')}
        </ComingSoon>
        <ComingSoon icon="emoji_events" illustration="trophy" title={t('soon.leaderboard.title')} badge={t('soon.badge')}>
          {t('soon.leaderboard.body')}
        </ComingSoon>
        <ComingSoon icon="groups" illustration="volunteers" title={t('soon.squads.title')} badge={t('soon.badge')}>
          {t('soon.squads.body')}
        </ComingSoon>
      </section>
    </div>
  );
}

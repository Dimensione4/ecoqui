import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { CopyButton } from '@/components/CopyButton';
import { CentresList } from '@/features/centres/CentresList';
import { ReporterSignature } from '@/features/map/ReporterSignature';
import { StatusTimeline } from '@/features/report/StatusTimeline';
import { ReportActions } from '@/features/report/ReportActions';
import { Link } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/params';
import {
  createServerReportsApi,
  isApiError,
  isSafeReportId,
  resolveApiUrl,
  type Report,
} from '@/lib/api';
import { publicConfig } from '@/lib/config';
import { statusColors } from '@/lib/design/tokens';
import { formatCoordinates, openStreetMapUrl } from '@/lib/geo';
import { isIndexableStatus } from '@/lib/seo/indexing';
import { buildPageMetadata, truncate } from '@/lib/seo/site';

type Props = { params: Promise<{ locale: string; id: string }> };

type Loaded = { kind: 'ok'; report: Report } | { kind: 'missing' } | { kind: 'unavailable' };

/** Una sola chiamata all'API per richiesta, condivisa tra metadati e pagina. */
const loadReport = cache(async (id: string): Promise<Loaded> => {
  if (!isSafeReportId(id)) return { kind: 'missing' };
  try {
    return { kind: 'ok', report: await createServerReportsApi().get(id, { cache: 'no-store' }) };
  } catch (error) {
    return isApiError(error) && error.isNotFound ? { kind: 'missing' } : { kind: 'unavailable' };
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const loaded = await loadReport(id);
  const t = await getTranslations({ locale, namespace: 'reportDetail' });
  const path = `/segnalazioni/${encodeURIComponent(id)}`;

  if (loaded.kind !== 'ok') {
    return buildPageMetadata({
      locale,
      path,
      title: t('pageTitle'),
      description: t('metaDescriptionFallback'),
      noIndex: true,
    });
  }
  const { report } = loaded;
  const categories = await getTranslations({ locale, namespace: 'categories' });
  const category = categories(report.classification?.category ?? 'unknown');
  return buildPageMetadata({
    locale,
    path,
    title: t('metaTitle', { category }),
    description: report.description ? truncate(report.description) : t('metaDescriptionFallback'),
    noIndex: !isIndexableStatus(report.status),
  });
}

export default async function ReportDetailPage({ params }: Props) {
  const locale = await resolveLocale(params);
  const { id } = await params;
  const loaded = await loadReport(id);
  if (loaded.kind === 'missing') notFound();

  const t = await getTranslations({ locale, namespace: 'reportDetail' });

  if (loaded.kind === 'unavailable') {
    return (
      <Shell>
        <h1 className="type-headline-md text-on-surface">{t('pageTitle')}</h1>
        <p role="alert" className="type-body-lg text-on-surface-variant">
          {t('unavailable')}
        </p>
        <BackToMap label={t('backToMap')} />
      </Shell>
    );
  }

  const { report } = loaded;
  const root = await getTranslations({ locale });
  const format = await getFormatter({ locale });
  const category = report.classification?.category ?? 'unknown';
  const statusColor = (statusColors as Record<string, string>)[report.status.replace('_', '-')];
  // La posizione è pubblicata con precisione di circa 1 m (5 decimali), così chi interviene trova i
  // rifiuti; il nome di chi segnala non compare mai.
  const publicPoint = { lat: report.location.lat, lon: report.location.lon };
  const coordinates = formatCoordinates(publicPoint, 5);
  const accuracyM = report.accuracy_m;
  const adviceText =
    report.advice && root.has(report.advice.i18n_key) ? root(report.advice.i18n_key) : null;
  const photoUrl = (path: string) => resolveApiUrl(publicConfig.apiUrl, path);
  const beforePhoto = report.photo_urls[0];
  const morePhotos = report.photo_urls.slice(1);

  return (
    <Shell>
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-surface-container-high px-3 py-1 type-label-lg text-on-surface">
            {t('idLabel', { id: shortId(report.id) })}
          </span>
          <p className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-3 py-1 type-label-lg text-primary">
            <span
              aria-hidden="true"
              className="size-3 rounded-full"
              style={{ backgroundColor: statusColor }}
            />
            <span className="sr-only">{t('status')}: </span>
            {root(`status.${report.status}`)}
          </p>
          {report.is_hazardous ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-error px-3 py-1 type-label-lg text-on-error">
              <Icon name="warning" size="1rem" />
              {t('urgencyHazard')}
            </span>
          ) : null}
        </div>
        <h1 className="type-headline-md text-on-surface">{root(`categories.${category}`)}</h1>
        {report.classification?.summary ? (
          <p className="type-title-md text-on-surface">{report.classification.summary}</p>
        ) : null}
        <ReporterSignature
          reporter={report.reporter}
          submittedAt={report.submitted_at}
          prefix={root('map.preview.signedBy')}
          locale={locale}
        />
        <p className="type-body-md text-on-surface-variant">
          {t('submittedAt')}{' '}
          <time dateTime={report.submitted_at}>
            {format.dateTime(new Date(report.submitted_at), { dateStyle: 'long' })}
          </time>
        </p>
      </header>

      <Card as="section" level={2} aria-labelledby="where-title" className="flex flex-col gap-3">
        <h2 id="where-title" className="type-title-md text-on-surface">
          {t('location')}
        </h2>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-full bg-surface-container-high text-tertiary"
          >
            <Icon name="gps_fixed" />
          </span>
          <div className="flex flex-1 flex-col">
            <span className="type-label-lg text-on-surface-variant">{t('coordinates')}</span>
            <span className="type-title-md text-on-surface">{coordinates}</span>
          </div>
          <CopyButton
            text={coordinates}
            label={t('copy')}
            doneLabel={t('copied')}
            ariaLabel={t('copyAria')}
          />
        </div>
        <a
          href={openStreetMapUrl(publicPoint, 19)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex touch-target items-center gap-1 type-title-md text-primary underline"
        >
          {t('openMap')}
          <Icon name="open_in_new" size="1.25rem" />
        </a>
        {accuracyM != null ? (
          <p className="type-body-md text-on-surface-variant">
            {t('accuracy', { meters: Math.max(1, Math.round(accuracyM)) })}
          </p>
        ) : null}
        <p className="type-body-md text-on-surface-variant">{t('locationPrivacy')}</p>
      </Card>

      <section aria-labelledby="compare-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="compare-title" className="type-title-md text-on-surface">
            {t('compare')}
          </h2>
          <span className="type-label-lg text-on-surface-variant">{t('beforeAfter')}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <figure className="flex flex-col gap-1">
            {beforePhoto ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto utente servita dall'API
              <img
                src={photoUrl(beforePhoto)}
                alt={t('photoAlt', { index: 1 })}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="aspect-square w-full rounded-lg object-cover"
              />
            ) : (
              <div className="grid aspect-square w-full place-items-center rounded-lg bg-surface-container text-on-surface-variant">
                <Icon name="photo_camera" size="2rem" />
              </div>
            )}
            <figcaption className="type-label-lg text-on-surface-variant">{t('before')}</figcaption>
          </figure>
          <figure className="flex flex-col gap-1">
            {report.after_photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto utente servita dall'API
              <img
                src={photoUrl(report.after_photo_url)}
                alt={t('afterAlt')}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="aspect-square w-full rounded-lg object-cover"
              />
            ) : (
              <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-outline-variant bg-surface-container-low p-3 text-center">
                <Icon name="add_a_photo" size="2rem" className="text-on-surface-variant" />
                <span className="type-body-md text-on-surface-variant">{t('afterPending')}</span>
              </div>
            )}
            <figcaption className="type-label-lg text-on-surface-variant">{t('after')}</figcaption>
          </figure>
        </div>
        {morePhotos.length > 0 ? (
          <ul className="grid grid-cols-3 gap-2">
            {morePhotos.map((path, index) => (
              <li key={path} className="overflow-hidden rounded-md bg-surface-container">
                {/* eslint-disable-next-line @next/next/no-img-element -- foto utente servita dall'API */}
                <img
                  src={photoUrl(path)}
                  alt={t('photoAlt', { index: index + 2 })}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="aspect-square w-full object-cover"
                />
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <Card as="section" level={2} aria-labelledby="details-title" className="flex flex-col gap-4">
        <h2 id="details-title" className="type-title-md text-on-surface">
          {t('details')}
        </h2>
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-md bg-surface-container-low p-3">
            <dt className="type-label-lg text-on-surface-variant">{t('category')}</dt>
            <dd className="type-title-md text-on-surface">{root(`categories.${category}`)}</dd>
          </div>
          <div
            className={
              report.is_hazardous
                ? 'rounded-md bg-error-container p-3 text-on-error-container'
                : 'rounded-md bg-surface-container-low p-3'
            }
          >
            <dt className="type-label-lg">{t('urgency')}</dt>
            <dd className="type-title-md">
              {report.is_hazardous ? t('urgencyHazard') : t('urgencyNormal')}
            </dd>
          </div>
          {report.classification ? (
            <>
              <div className="rounded-md bg-surface-container-low p-3">
                <dt className="type-label-lg text-on-surface-variant">{t('volume')}</dt>
                <dd className="type-title-md text-on-surface">
                  {root(`volume.${report.classification.volume}`)}
                </dd>
              </div>
              <div className="rounded-md bg-surface-container-low p-3">
                <dt className="type-label-lg text-on-surface-variant">{t('packaging')}</dt>
                <dd className="type-title-md text-on-surface">
                  {root(`packaging.${report.classification.packaging}`)}
                </dd>
              </div>
            </>
          ) : null}
        </dl>
        {report.description ? (
          <div className="rounded-md bg-surface-container-low p-3">
            <h3 className="type-label-lg text-on-surface-variant">{t('notes')}</h3>
            {/* Testo dell'utente: reso come testo semplice (React lo esegue l'escape). */}
            <p className="mt-1 type-body-lg whitespace-pre-line text-on-surface">
              {report.description}
            </p>
          </div>
        ) : null}
        <p className="type-body-md text-on-surface-variant">
          {t('confirmations', { count: report.confirmations })}
        </p>
      </Card>

      {report.advice ? (
        <Card as="section" level={2} aria-labelledby="advice-title" className="flex flex-col gap-2">
          <h2 id="advice-title" className="type-title-md text-on-surface">
            {t('advice')}
          </h2>
          <p className="type-title-md text-primary">
            {root(`destination.${report.advice.destination}`)}
          </p>
          {adviceText ? <p className="type-body-lg text-on-surface">{adviceText}</p> : null}
          {report.advice.safety_notes.length > 0 ? (
            <>
              <h3 className="mt-2 type-label-lg text-on-surface-variant">{t('safety')}</h3>
              <ul className="list-disc pl-5 type-body-lg text-on-surface">
                {report.advice.safety_notes.map((key) =>
                  root.has(key) ? <li key={key}>{root(key)}</li> : null,
                )}
              </ul>
            </>
          ) : null}
          {report.advice.destination !== 'do_not_touch' ? (
            <div className="mt-3 flex flex-col gap-3">
              <h3 className="type-title-md text-on-surface">{root('centres.title')}</h3>
              <CentresList point={publicPoint} />
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card as="section" level={2} aria-labelledby="timeline-title" className="flex flex-col gap-4">
        <h2 id="timeline-title" className="type-title-md text-on-surface">
          {t('timeline')}
        </h2>
        {report.status === 'rejected' ? (
          <p role="status" className="type-body-lg text-on-surface">
            {t('rejected')}
            {report.rejection_reason ? ` ${t('rejectedWhy', { reason: report.rejection_reason })}` : ''}
          </p>
        ) : (
          <StatusTimeline
            status={report.status}
            labels={{
              submitted: root('status.submitted'),
              verified: root('status.verified'),
              in_progress: root('status.in_progress'),
              cleaned: root('status.cleaned'),
            }}
            listLabel={t('timeline')}
          />
        )}
        <ReportActions reportId={report.id} status={report.status} />
      </Card>

      <BackToMap label={t('backToMap')} />
    </Shell>
  );
}

/** ID breve leggibile (i primi 8 caratteri, maiuscoli). */
function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <article className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 pt-6 pb-nav-clearance">
      {children}
    </article>
  );
}

function BackToMap({ label }: { label: string }) {
  return (
    <Link href="/" className={buttonStyles({ variant: 'secondary', size: 'lg' })}>
      {label}
    </Link>
  );
}

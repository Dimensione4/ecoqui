import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { cache } from 'react';
import { buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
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
import { coarsen, formatCoordinates, openStreetMapUrl } from '@/lib/geo';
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
  // Pubblico: solo la posizione arrotondata (~100 m), mai quella esatta né dati personali.
  const publicPoint = coarsen(report.location);
  const adviceText =
    report.advice && root.has(report.advice.i18n_key) ? root(report.advice.i18n_key) : null;

  return (
    <Shell>
      <header className="flex flex-col gap-2">
        <h1 className="type-headline-md text-on-surface">{root(`categories.${category}`)}</h1>
        <p className="inline-flex items-center gap-2 type-title-md text-on-surface">
          <span
            aria-hidden="true"
            className="size-3 rounded-full"
            style={{ backgroundColor: statusColor }}
          />
          <span className="sr-only">{t('status')}: </span>
          {root(`status.${report.status}`)}
        </p>
        <p className="type-body-md text-on-surface-variant">
          {t('submittedAt')}{' '}
          <time dateTime={report.submitted_at}>
            {format.dateTime(new Date(report.submitted_at), { dateStyle: 'long' })}
          </time>
        </p>
      </header>

      {report.description ? (
        <section aria-labelledby="desc-title" className="flex flex-col gap-1">
          <h2 id="desc-title" className="type-title-md text-on-surface">
            {t('description')}
          </h2>
          {/* Testo dell'utente: reso come testo semplice (React lo esegue l'escape). */}
          <p className="type-body-lg whitespace-pre-line text-on-surface">{report.description}</p>
        </section>
      ) : null}

      {report.photo_urls.length > 0 ? (
        <section aria-labelledby="photos-title" className="flex flex-col gap-2">
          <h2 id="photos-title" className="type-title-md text-on-surface">
            {t('photos')}
          </h2>
          <ul className="grid grid-cols-2 gap-2">
            {report.photo_urls.map((path, index) => {
              const url = resolveApiUrl(publicConfig.apiUrl, path);
              return (
                <li key={path} className="overflow-hidden rounded-md bg-surface-container">
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto utente da storage esterno */}
                  <img
                    src={url}
                    alt={t('photoAlt', { index: index + 1 })}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full object-cover"
                  />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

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
        </Card>
      ) : null}

      <section aria-labelledby="where-title" className="flex flex-col gap-1">
        <h2 id="where-title" className="type-title-md text-on-surface">
          {t('location')}
        </h2>
        <p className="type-body-lg text-on-surface">{formatCoordinates(publicPoint)}</p>
        <a
          href={openStreetMapUrl(publicPoint)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex touch-target items-center gap-1 type-title-md text-primary underline"
        >
          {t('openMap')}
          <Icon name="arrow_forward" size="1.25rem" />
        </a>
        <p className="type-body-md text-on-surface-variant">{t('locationPrivacy')}</p>
      </section>

      <p className="type-body-md text-on-surface-variant">
        {t('confirmations', { count: report.confirmations })}
      </p>
      <BackToMap label={t('backToMap')} />
    </Shell>
  );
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

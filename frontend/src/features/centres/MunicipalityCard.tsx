'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { browserCentresApi, isApiError, type CollectionCentre, type Point } from '@/lib/api';
import { CentreCard } from './CentreCard';
import { getCurrentPoint } from './geolocate';
import { forgetMunicipality, rememberMunicipality, useStoredMunicipality } from './useStoredMunicipality';

type Phase =
  | { kind: 'idle' }
  | { kind: 'locating' }
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'noPosition' }
  | { kind: 'notDeployed' }
  | { kind: 'error' }
  | {
      kind: 'ready';
      /** null = il punto è fuori dai Comuni coperti. */
      municipality: string | null;
      nearest: CollectionCentre | null;
      at: Date;
    };

/**
 * Profilo → "Il tuo Comune": chiede la posizione solo quando l'utente lo chiede, mostra il Comune
 * e il centro di raccolta più vicino, e ricorda il Comune (codice e nome) su questo dispositivo.
 */
export function MunicipalityCard() {
  const t = useTranslations('centres.myMunicipality');
  const centresT = useTranslations('centres');
  const locale = useLocale();
  const saved = useStoredMunicipality();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  async function find() {
    setPhase({ kind: 'locating' });
    let point: Point;
    try {
      point = await getCurrentPoint();
    } catch (error) {
      setPhase({ kind: error instanceof Error && error.message === 'denied' ? 'denied' : 'noPosition' });
      return;
    }
    setPhase({ kind: 'loading' });
    try {
      const data = await browserCentresApi.findNear(point);
      if (data.municipality) rememberMunicipality(data.municipality);
      const nearest = [...data.centres].sort((a, b) => a.distance_m - b.distance_m)[0] ?? null;
      setPhase({
        kind: 'ready',
        municipality: data.municipality?.name ?? null,
        nearest,
        at: new Date(),
      });
    } catch (error) {
      setPhase({ kind: isApiError(error) && error.isNotFound ? 'notDeployed' : 'error' });
    }
  }

  function change() {
    forgetMunicipality();
    setPhase({ kind: 'idle' });
  }

  const busy = phase.kind === 'locating' || phase.kind === 'loading';
  const name = phase.kind === 'ready' ? (phase.municipality ?? saved?.name) : saved?.name;
  const hasMunicipality = Boolean(saved) || (phase.kind === 'ready' && phase.municipality !== null);

  return (
    <Card
      as="section"
      level={2}
      aria-labelledby="my-municipality-title"
      className="flex flex-col gap-3"
    >
      <h2 id="my-municipality-title" className="type-headline-sm text-on-surface">
        {t('title')}
      </h2>

      {name ? (
        <p className="flex items-center gap-2 type-title-md text-on-surface">
          <Icon name="account_balance" className="text-primary" />
          {name}
        </p>
      ) : null}

      {busy ? (
        <p role="status" className="type-body-md text-on-surface-variant">
          {t('finding')}
        </p>
      ) : null}
      {phase.kind === 'denied' ? (
        <p role="alert" className="type-body-md text-on-surface">
          {t('denied')}
        </p>
      ) : null}
      {phase.kind === 'noPosition' ? (
        <p role="alert" className="type-body-md text-on-surface">
          {t('noPosition')}
        </p>
      ) : null}
      {phase.kind === 'notDeployed' ? (
        <p className="type-body-md text-on-surface-variant">{centresT('unavailable')}</p>
      ) : null}
      {phase.kind === 'error' ? (
        <p role="alert" className="type-body-md text-on-surface">
          {centresT('error')}
        </p>
      ) : null}

      {phase.kind === 'ready' && phase.municipality === null ? (
        <p className="type-body-md text-on-surface">{t('notCovered')}</p>
      ) : null}
      {phase.kind === 'ready' && phase.municipality !== null ? (
        phase.nearest ? (
          <>
            <h3 className="type-label-lg text-on-surface-variant">{t('nearest')}</h3>
            <ul className="flex flex-col gap-3">
              <CentreCard centre={phase.nearest} now={phase.at} locale={locale} />
            </ul>
          </>
        ) : (
          <p className="type-body-md text-on-surface-variant">{centresT('empty')}</p>
        )
      ) : null}

      {!hasMunicipality && phase.kind === 'idle' ? (
        <p className="type-body-md text-on-surface-variant">{t('intro')}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          variant={hasMunicipality ? 'tonal' : 'primary'}
          icon="my_location"
          loading={phase.kind === 'locating'}
          disabled={busy}
          onClick={() => void find()}
        >
          {hasMunicipality && phase.kind !== 'ready' ? t('showCentres') : t('find')}
        </Button>
        {saved ? (
          <Button variant="ghost" disabled={busy} onClick={change}>
            {t('change')}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

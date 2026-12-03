'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Point } from '@/lib/api/schemas';
import { publicConfig } from '@/lib/config';
import { MapView } from '@/features/map/MapViewLazy';
import { wasMovedByHand } from './gps-fix';

export interface LocationPickerProps {
  initial: Point;
  /** Precisione (metri) del rilevamento GPS di partenza, se c'è. */
  accuracyM?: number | null;
  /** `manual` = l'utente ha spostato la mappa: il punto non vale più come lettura GPS. */
  onConfirm: (point: Point, manual: boolean) => void;
  onCancel: () => void;
}

/** Zoom di partenza: con le ortofoto ad alta risoluzione si vede il rifiuto, senza si vedono gli edifici. */
const ZOOM_SATELLITE = 19;
const ZOOM_MAP = 18;

/**
 * "Affina sulla mappa": si apre sul satellite (se c'è un'immagine nitida) centrato sul punto GPS;
 * il segnaposto è fisso al centro e l'utente sposta la mappa sotto di esso.
 */
export function LocationPicker({ initial, accuracyM, onConfirm, onCancel }: LocationPickerProps) {
  const t = useTranslations();
  const [point, setPoint] = useState<Point>(initial);
  const hiRes = publicConfig.orthoProvider !== 'sentinel';
  const manual = wasMovedByHand(initial, point);
  const status = manual
    ? t('report.details.location.manualPlaced')
    : accuracyM != null
      ? t('report.details.location.gpsPlaced', { meters: Math.max(1, Math.round(accuracyM)) })
      : null;

  return (
    <div className="flex flex-col gap-4">
      <p className="type-body-lg text-on-surface">{t('map.pick.hint')}</p>
      <div className="h-[55dvh] overflow-hidden rounded-lg border-2 border-outline-variant">
        <MapView
          reports={[]}
          pickMode
          initialSatellite={hiRes}
          initialCenter={initial}
          initialZoom={hiRes ? ZOOM_SATELLITE : ZOOM_MAP}
          onMoveEnd={setPoint}
        />
      </div>
      {status ? (
        <p role="status" className="type-label-lg text-on-surface-variant">
          {status}
        </p>
      ) : null}
      <div className="flex flex-col gap-3">
        <Button size="lg" icon="check_circle" onClick={() => onConfirm(point, manual)}>
          {t('report.details.location.confirm')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('report.details.location.cancel')}
        </Button>
      </div>
    </div>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Point } from '@/lib/api/schemas';
import { MapView } from '@/features/map/MapViewLazy';

export interface LocationPickerProps {
  initial: Point;
  onConfirm: (point: Point) => void;
  onCancel: () => void;
}

/** "Correggi sulla mappa": l'utente sposta la mappa sotto un segnaposto fisso e conferma. */
export function LocationPicker({ initial, onConfirm, onCancel }: LocationPickerProps) {
  const t = useTranslations();
  const [point, setPoint] = useState<Point>(initial);
  return (
    <div className="flex flex-col gap-4">
      <p className="type-body-lg text-on-surface">{t('map.pick.hint')}</p>
      <div className="h-[55dvh] overflow-hidden rounded-lg border-2 border-outline-variant">
        <MapView
          reports={[]}
          pickMode
          initialCenter={initial}
          initialZoom={17}
          onMoveEnd={setPoint}
        />
      </div>
      <div className="flex flex-col gap-3">
        <Button size="lg" icon="check_circle" onClick={() => onConfirm(point)}>
          {t('report.details.location.confirm')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('report.details.location.cancel')}
        </Button>
      </div>
    </div>
  );
}

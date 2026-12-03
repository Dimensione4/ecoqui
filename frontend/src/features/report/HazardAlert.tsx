'use client';

import { useTranslations } from 'next-intl';
import { Icon3D } from '@/components/ui/icon3d';

/** Avviso rosso fisso per la categoria "pericolosi": non si può chiudere e viene annunciato dai lettori di schermo. */
export function HazardAlert() {
  const t = useTranslations('report.details.hazard');
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-sm border-2 border-error bg-error-container p-4 text-on-error-container"
    >
      <Icon3D name="warning" size={48} className="shrink-0" />
      <div>
        <p className="type-title-md font-bold">{t('title')}</p>
        <p className="mt-1 type-body-lg">{t('body')}</p>
      </div>
    </div>
  );
}

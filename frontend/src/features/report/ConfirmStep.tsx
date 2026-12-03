'use client';

import { useTranslations } from 'next-intl';
import { Button, buttonStyles } from '@/components/ui/button';
import { Icon3D } from '@/components/ui/icon3d';
import { Link } from '@/i18n/navigation';

export interface ConfirmStepProps {
  reportId: string;
  onAnother: () => void;
}

/** Passo 3: conferma di invio. */
export function ConfirmStep({ reportId, onAnother }: ConfirmStepProps) {
  const t = useTranslations('report');
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <Icon3D name="celebrate" size={112} priority />
      <p className="type-body-lg text-on-surface">{t('confirm.body')}</p>
      <p className="type-label-lg text-primary">{t('details.points')}</p>
      <div className="flex w-full flex-col gap-3">
        <Link
          href={`/segnalazioni/${encodeURIComponent(reportId)}`}
          className={buttonStyles({ size: 'lg', fullWidth: true, shape: 'square' })}
        >
          {t('confirm.view')}
        </Link>
        <Button variant="secondary" size="lg" fullWidth shape="square" onClick={onAnother}>
          {t('confirm.another')}
        </Button>
        <Link href="/" className={buttonStyles({ variant: 'ghost', fullWidth: true, shape: 'square' })}>
          {t('confirm.toMap')}
        </Link>
      </div>
    </div>
  );
}

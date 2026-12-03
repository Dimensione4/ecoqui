'use client';

import { useTranslations } from 'next-intl';
import type { Dispatch } from 'react';
import { Button } from '@/components/ui/button';
import { CameraCapture } from './CameraCapture';
import type { WizardState } from './model';
import type { WizardAction } from './wizard-reducer';

export interface PhotoStepProps {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
}

/** Passo 1: scatto o scelta delle foto. */
export function PhotoStep({ state, dispatch }: PhotoStepProps) {
  const t = useTranslations('report');
  const common = useTranslations('common');
  return (
    <div className="flex flex-col gap-6">
      <p className="type-body-lg text-on-surface-variant">{t('photo.subtitle')}</p>
      <CameraCapture
        photos={state.photos}
        onChange={(photos) => dispatch({ type: 'setPhotos', photos })}
      />
      <p className="type-body-md text-on-surface-variant">{t('photo.privacyNote')}</p>
      <Button
        size="lg"
        fullWidth
        shape="square"
        icon="arrow_forward"
        disabled={state.photos.length === 0}
        onClick={() => dispatch({ type: 'goTo', step: 'details' })}
      >
        {common('continue')}
      </Button>
    </div>
  );
}

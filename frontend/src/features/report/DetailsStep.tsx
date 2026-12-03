'use client';

import { useTranslations } from 'next-intl';
import type { Dispatch } from 'react';
import { Button, buttonStyles } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextArea } from '@/components/ui/text-field';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/cn';
import { CameraCapture } from './CameraCapture';
import { CategoryPicker } from './CategoryPicker';
import { HazardAlert } from './HazardAlert';
import { LocationCard } from './LocationCard';
import { SeverityPicker } from './SeverityPicker';
import { MAX_DESCRIPTION, type SubmitErrorKind, type WizardState } from './model';
import { isHazardous, type SubmitBlocker, type WizardAction } from './wizard-reducer';

export interface DetailsStepProps {
  state: WizardState;
  dispatch: Dispatch<WizardAction>;
  onSubmit: () => void;
  /** Cosa impedisce l'invio, mostrato dopo un tentativo. */
  blocker: SubmitBlocker | null;
}

/** Passo 2 (Stitch): foto, posizione, categoria, gravità, descrizione e invio. */
export function DetailsStep({ state, dispatch, onSubmit, blocker }: DetailsStepProps) {
  const t = useTranslations('report.details');
  const submitting = state.submit.status === 'submitting';
  const failed = state.submit.status === 'error' ? state.submit.kind : null;

  return (
    <div className="flex flex-col gap-6">
      <Card
        as="section"
        level={2}
        shape="square"
        aria-labelledby="photo-card-title"
        className="flex flex-col gap-3"
      >
        <h3 id="photo-card-title" className="type-title-md text-on-surface">
          {t('photoCard.title')}
        </h3>
        <CameraCapture
          variant="compact"
          photos={state.photos}
          onChange={(photos) => dispatch({ type: 'setPhotos', photos })}
        />
      </Card>

      <LocationCard
        location={state.location}
        onLocation={(location) => dispatch({ type: 'setLocation', location })}
        onFix={() => dispatch({ type: 'setPicking', value: true })}
      />

      <CategoryPicker
        value={state.category}
        onChange={(category) => dispatch({ type: 'setCategory', category })}
      />
      {isHazardous(state) ? <HazardAlert /> : null}

      <SeverityPicker
        value={state.severity}
        onChange={(severity) => dispatch({ type: 'setSeverity', severity })}
      />

      <TextArea
        label={t('description.label')}
        placeholder={t('description.placeholder')}
        hint={t('description.counter', { count: state.description.length, max: MAX_DESCRIPTION })}
        value={state.description}
        maxLength={MAX_DESCRIPTION}
        onChange={(event) => dispatch({ type: 'setDescription', value: event.target.value })}
      />

      <div className="flex flex-col gap-3">
        {blocker ? (
          <p role="alert" className="type-body-lg text-error">
            {t(blocker)}
          </p>
        ) : null}
        {failed ? <SubmitError kind={failed} /> : null}
        <Button size="lg" fullWidth shape="square" loading={submitting} icon="send" onClick={onSubmit}>
          {submitting ? t('submitting') : t('submit')}
        </Button>
        <p className="text-center type-label-lg text-primary">{t('points')}</p>
      </div>
    </div>
  );
}

function SubmitError({ kind }: { kind: SubmitErrorKind }) {
  const t = useTranslations('report.error');
  return (
    <div
      role="alert"
      className="rounded-sm border-2 border-error bg-error-container p-4 text-on-error-container"
    >
      <p className="type-title-md font-bold">{t('title')}</p>
      <p className="mt-1 type-body-lg">{t(kind)}</p>
      {kind === 'unauthorized' ? (
        <Link
          href={{ pathname: '/accedi', query: { returnTo: '/segnala' } }}
          className={cn(buttonStyles({ variant: 'tonal', size: 'lg', shape: 'square' }), 'mt-3')}
        >
          {t('signIn')}
        </Link>
      ) : null}
    </div>
  );
}

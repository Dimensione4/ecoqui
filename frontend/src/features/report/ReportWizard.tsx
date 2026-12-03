'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useReducer, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Stepper } from '@/components/ui/stepper';
import { browserReportsApi, isApiError } from '@/lib/api';
import { MAP_DEFAULTS } from '@/lib/config';
import { revokePhotos } from './CameraCapture';
import { ConfirmStep } from './ConfirmStep';
import { DetailsStep } from './DetailsStep';
import { LocationPicker } from './LocationPicker';
import { PhotoStep } from './PhotoStep';
import { accuracyForSubmit } from './gps-fix';
import { WIZARD_STEPS, initialWizardState } from './model';
import { stepNumber, validateForSubmit, wizardReducer, type SubmitBlocker } from './wizard-reducer';

/** Flusso di segnalazione in 3 passi: Foto → Dettagli → Conferma. */
export function ReportWizard() {
  const t = useTranslations('report');
  const common = useTranslations('common');
  const [state, dispatch] = useReducer(wizardReducer, initialWizardState);
  const [blocker, setBlocker] = useState<SubmitBlocker | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const photosRef = useRef(state.photos);
  const mounted = useRef(false);

  useEffect(() => {
    photosRef.current = state.photos;
  });

  // Libera gli URL delle anteprime quando si esce dalla pagina.
  useEffect(() => () => revokePhotos(photosRef.current), []);

  // Al cambio di passo il focus va al titolo del passo (tastiera e lettori di schermo).
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [state.step, state.pickingLocation]);

  async function submit() {
    const missing = validateForSubmit(state);
    setBlocker(missing);
    if (missing || state.location.status !== 'ready') return;

    dispatch({ type: 'submitStart' });
    try {
      const report = await browserReportsApi.create({
        photos: state.photos.map((p) => p.file),
        location: state.location.point,
        categoryHint: state.category ?? 'other',
        severity: state.severity,
        description: state.description,
        accuracyM: accuracyForSubmit(state.location),
      });
      dispatch({ type: 'submitSuccess', reportId: report.id });
    } catch (error) {
      dispatch({
        type: 'submitError',
        kind: !isApiError(error)
          ? 'generic'
          : error.isNetwork
            ? 'network'
            : error.isUnauthorized
              ? 'unauthorized'
              : 'generic',
      });
    }
  }

  function startOver() {
    revokePhotos(state.photos);
    dispatch({ type: 'reset' });
  }

  const steps = WIZARD_STEPS.map((id) => ({ id, label: t(`steps.${id}`) }));
  const heading = state.pickingLocation
    ? t('details.location.pickTitle')
    : state.step === 'photo'
      ? t('photo.title')
      : state.step === 'details'
        ? t('details.title')
        : t('confirm.title');

  const pickCenter = state.location.status === 'ready' ? state.location.point : MAP_DEFAULTS.center;

  return (
    <div className="flex flex-col gap-6">
      <Stepper
        steps={steps}
        current={stepNumber(state.step)}
        label={t('stepperLabel')}
        progressText={t('stepOf', { current: stepNumber(state.step), total: WIZARD_STEPS.length })}
      />

      <h2 ref={headingRef} tabIndex={-1} className="type-headline-md text-on-surface outline-none">
        {heading}
      </h2>

      {state.pickingLocation ? (
        <LocationPicker
          initial={pickCenter}
          accuracyM={state.location.status === 'ready' ? state.location.accuracyM : null}
          onCancel={() => dispatch({ type: 'setPicking', value: false })}
          onConfirm={(point, manual) => {
            // Mappa non toccata: resta la lettura GPS (con la sua precisione); altrimenti "a mano".
            if (manual || state.location.status !== 'ready') {
              dispatch({
                type: 'setLocation',
                location: { status: 'ready', point, accuracyM: null, source: 'manual' },
              });
            }
            dispatch({ type: 'setPicking', value: false });
          }}
        />
      ) : state.step === 'photo' ? (
        <PhotoStep state={state} dispatch={dispatch} />
      ) : state.step === 'details' ? (
        <>
          <DetailsStep state={state} dispatch={dispatch} onSubmit={submit} blocker={blocker} />
          <Button
            variant="ghost"
            shape="square"
            icon="arrow_back"
            onClick={() => dispatch({ type: 'goTo', step: 'photo' })}
          >
            {common('back')}
          </Button>
        </>
      ) : state.submit.status === 'success' ? (
        <ConfirmStep reportId={state.submit.reportId} onAnother={startOver} />
      ) : null}
    </div>
  );
}

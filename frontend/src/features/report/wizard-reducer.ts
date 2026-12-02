import type { CategoryHint, Severity } from '@/lib/api/schemas';
import {
  MAX_DESCRIPTION,
  WIZARD_STEPS,
  initialWizardState,
  type LocationState,
  type PhotoItem,
  type WizardState,
  type WizardStep,
} from './model';

export type WizardAction =
  | { type: 'setPhotos'; photos: PhotoItem[] }
  | { type: 'goTo'; step: WizardStep }
  | { type: 'setLocation'; location: LocationState }
  | { type: 'setCategory'; category: CategoryHint }
  | { type: 'setSeverity'; severity: Severity }
  | { type: 'setDescription'; value: string }
  | { type: 'setAnonymous'; value: boolean }
  | { type: 'setPicking'; value: boolean }
  | { type: 'submitStart' }
  | { type: 'submitSuccess'; reportId: string }
  | { type: 'submitError'; kind: 'network' | 'generic' }
  | { type: 'reset' };

/** Numero del passo, da 1. */
export function stepNumber(step: WizardStep): number {
  return WIZARD_STEPS.indexOf(step) + 1;
}

export function isHazardous(state: WizardState): boolean {
  return state.category === 'hazardous';
}

export type SubmitBlocker = 'needPhoto' | 'needLocation';

/** Cosa manca per poter inviare (null = si può inviare). */
export function validateForSubmit(state: WizardState): SubmitBlocker | null {
  if (state.photos.length === 0) return 'needPhoto';
  if (state.location.status !== 'ready') return 'needLocation';
  return null;
}

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case 'setPhotos': {
      // Senza foto non si può restare ai passi successivi.
      const step = action.photos.length === 0 && state.step === 'details' ? 'photo' : state.step;
      return { ...state, photos: action.photos, step };
    }
    case 'goTo': {
      if (state.submit.status === 'success') return state; // dopo l'invio si riparte solo con reset
      if (action.step === 'confirm') return state; // "confirm" si raggiunge solo inviando
      if (action.step === 'details' && state.photos.length === 0) return state;
      return { ...state, step: action.step, pickingLocation: false };
    }
    case 'setLocation': {
      // Una posizione scelta a mano non viene sovrascritta da un GPS che arriva in ritardo.
      const current = state.location;
      if (
        current.status === 'ready' &&
        current.source === 'manual' &&
        action.location.status !== 'ready'
      ) {
        return state;
      }
      if (
        current.status === 'ready' &&
        current.source === 'manual' &&
        action.location.status === 'ready' &&
        action.location.source === 'gps'
      ) {
        return state;
      }
      return { ...state, location: action.location };
    }
    case 'setCategory':
      return { ...state, category: action.category };
    case 'setSeverity':
      return { ...state, severity: action.severity };
    case 'setDescription':
      return { ...state, description: action.value.slice(0, MAX_DESCRIPTION) };
    case 'setAnonymous':
      return { ...state, anonymous: action.value };
    case 'setPicking':
      return { ...state, pickingLocation: action.value };
    case 'submitStart':
      if (state.submit.status === 'submitting') return state;
      return { ...state, submit: { status: 'submitting' } };
    case 'submitSuccess':
      return {
        ...state,
        step: 'confirm',
        submit: { status: 'success', reportId: action.reportId },
      };
    case 'submitError':
      return { ...state, submit: { status: 'error', kind: action.kind } };
    case 'reset':
      return initialWizardState;
  }
}

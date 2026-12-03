import type { IconName } from '@/components/ui/icon';
import type { CategoryHint, Point, Severity, WasteCategory } from '@/lib/api/schemas';

export const WIZARD_STEPS = ['photo', 'details', 'confirm'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export const MAX_PHOTOS = 5; // come MAX_PHOTOS del backend
export const MAX_DESCRIPTION = 1000; // come MAX_DESCRIPTION del backend

export interface PhotoItem {
  id: string;
  /** File già ridimensionato (max 2048 px, WebP) e senza metadati EXIF. */
  file: File;
  /** URL temporaneo (blob:) per l'anteprima: va revocato quando la foto esce dallo stato. */
  previewUrl: string;
}

export type LocationState =
  /** `accuracyM`: migliore precisione (metri) ottenuta finora mentre il GPS si assesta. */
  | { status: 'locating'; accuracyM?: number | null }
  | { status: 'ready'; point: Point; accuracyM: number | null; source: 'gps' | 'manual' }
  | { status: 'denied' }
  | { status: 'unavailable' };

/** unauthorized = 401: serve l'accesso (il backend non accetta segnalazioni senza account). */
export type SubmitErrorKind = 'network' | 'unauthorized' | 'generic';

export type SubmitState =
  | { status: 'idle' }
  | { status: 'submitting' }
  | { status: 'success'; reportId: string }
  | { status: 'error'; kind: SubmitErrorKind };

export interface WizardState {
  step: WizardStep;
  photos: PhotoItem[];
  location: LocationState;
  category: CategoryHint | null;
  severity: Severity;
  description: string;
  /** true mentre l'utente corregge la posizione sulla mappa. */
  pickingLocation: boolean;
  submit: SubmitState;
}

export const initialWizardState: WizardState = {
  step: 'photo',
  photos: [],
  location: { status: 'locating' },
  category: null,
  severity: 'medium',
  description: '',
  pickingLocation: false,
  submit: { status: 'idle' },
};

/** Categorie mostrate nel selettore (Stitch). Le chiavi dei testi sono report.details.category.<value>. */
export const CATEGORY_OPTIONS: ReadonlyArray<{
  value: CategoryHint;
  icon: IconName;
  /** Categoria di rifiuto che dà aspetto alla tessera 3D ("other" = rifiuti misti). */
  category: WasteCategory;
}> = [
  { value: 'plastic', icon: 'recycling', category: 'plastic' },
  { value: 'weee', icon: 'devices_other', category: 'weee' },
  { value: 'hazardous', icon: 'warning', category: 'hazardous' },
  { value: 'bulky', icon: 'chair', category: 'bulky' },
  { value: 'other', icon: 'more_horiz', category: 'mixed' },
];

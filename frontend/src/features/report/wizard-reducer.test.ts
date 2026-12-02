import { describe, expect, it } from 'vitest';
import { initialWizardState, MAX_DESCRIPTION, type PhotoItem, type WizardState } from './model';
import { isHazardous, stepNumber, validateForSubmit, wizardReducer } from './wizard-reducer';

const photo = (id = 'p1'): PhotoItem => ({
  id,
  file: new File(['x'], `${id}.webp`, { type: 'image/webp' }),
  previewUrl: `blob:${id}`,
});

const reduce = (state: WizardState, ...actions: Parameters<typeof wizardReducer>[1][]) =>
  actions.reduce(wizardReducer, state);

describe('stepper del wizard', () => {
  it('parte dal passo 1 (Foto)', () => {
    expect(initialWizardState.step).toBe('photo');
    expect(stepNumber('photo')).toBe(1);
    expect(stepNumber('details')).toBe(2);
    expect(stepNumber('confirm')).toBe(3);
  });

  it('non passa ai dettagli senza foto', () => {
    expect(reduce(initialWizardState, { type: 'goTo', step: 'details' }).step).toBe('photo');
  });

  it('passa ai dettagli con almeno una foto e può tornare indietro', () => {
    const withPhoto = reduce(initialWizardState, { type: 'setPhotos', photos: [photo()] });
    const details = reduce(withPhoto, { type: 'goTo', step: 'details' });
    expect(details.step).toBe('details');
    expect(reduce(details, { type: 'goTo', step: 'photo' }).step).toBe('photo');
  });

  it("togliendo l'ultima foto dai dettagli si torna al passo Foto", () => {
    const state = reduce(
      initialWizardState,
      { type: 'setPhotos', photos: [photo()] },
      { type: 'goTo', step: 'details' },
      { type: 'setPhotos', photos: [] },
    );
    expect(state.step).toBe('photo');
  });

  it("il passo Conferma si raggiunge solo con l'invio riuscito", () => {
    const state = reduce(
      initialWizardState,
      { type: 'setPhotos', photos: [photo()] },
      { type: 'goTo', step: 'confirm' },
    );
    expect(state.step).toBe('photo');
    const sent = reduce(state, { type: 'submitSuccess', reportId: 'abc' });
    expect(sent.step).toBe('confirm');
    expect(sent.submit).toEqual({ status: 'success', reportId: 'abc' });
    // dopo l'invio non si torna indietro: si riparte con reset
    expect(reduce(sent, { type: 'goTo', step: 'details' }).step).toBe('confirm');
    expect(reduce(sent, { type: 'reset' })).toEqual(initialWizardState);
  });
});

describe('validazione e dettagli', () => {
  it('per inviare servono foto e posizione', () => {
    expect(validateForSubmit(initialWizardState)).toBe('needPhoto');
    const withPhoto = reduce(initialWizardState, { type: 'setPhotos', photos: [photo()] });
    expect(validateForSubmit(withPhoto)).toBe('needLocation');
    const ready = reduce(withPhoto, {
      type: 'setLocation',
      location: { status: 'ready', point: { lat: 45.5, lon: 9.6 }, accuracyM: 8, source: 'gps' },
    });
    expect(validateForSubmit(ready)).toBeNull();
  });

  it('la categoria "pericolosi" attiva l\'avviso, le altre no', () => {
    expect(isHazardous(initialWizardState)).toBe(false);
    expect(
      isHazardous(reduce(initialWizardState, { type: 'setCategory', category: 'hazardous' })),
    ).toBe(true);
    expect(
      isHazardous(reduce(initialWizardState, { type: 'setCategory', category: 'plastic' })),
    ).toBe(false);
  });

  it('una posizione scelta a mano non viene sovrascritta dal GPS in ritardo', () => {
    const manual = reduce(initialWizardState, {
      type: 'setLocation',
      location: { status: 'ready', point: { lat: 1, lon: 2 }, accuracyM: null, source: 'manual' },
    });
    const late = reduce(manual, {
      type: 'setLocation',
      location: { status: 'ready', point: { lat: 9, lon: 9 }, accuracyM: 5, source: 'gps' },
    });
    expect(late.location).toEqual(manual.location);
    const denied = reduce(manual, { type: 'setLocation', location: { status: 'denied' } });
    expect(denied.location).toEqual(manual.location);
  });

  it('limita la descrizione a 1000 caratteri', () => {
    const state = reduce(initialWizardState, {
      type: 'setDescription',
      value: 'a'.repeat(MAX_DESCRIPTION + 50),
    });
    expect(state.description).toHaveLength(MAX_DESCRIPTION);
  });

  it('non invia due volte in parallelo', () => {
    const once = reduce(initialWizardState, { type: 'submitStart' });
    expect(reduce(once, { type: 'submitStart' })).toBe(once);
    expect(reduce(once, { type: 'submitError', kind: 'network' }).submit).toEqual({
      status: 'error',
      kind: 'network',
    });
  });

  it('distingue il 401 (serve l\'accesso) dagli altri errori', () => {
    const once = reduce(initialWizardState, { type: 'submitStart' });
    expect(reduce(once, { type: 'submitError', kind: 'unauthorized' }).submit).toEqual({
      status: 'error',
      kind: 'unauthorized',
    });
  });
});

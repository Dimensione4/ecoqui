import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReducer } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { DetailsStep } from './DetailsStep';
import { initialWizardState } from './model';
import { wizardReducer } from './wizard-reducer';

function Harness({ onSubmit = () => {} }: { onSubmit?: () => void }) {
  const [state, dispatch] = useReducer(wizardReducer, { ...initialWizardState, step: 'details' });
  return <DetailsStep state={state} dispatch={dispatch} onSubmit={onSubmit} blocker={null} />;
}

beforeEach(() => {
  // GPS che non risponde mai: il test non dipende dalla posizione.
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: vi.fn() },
  });
});

describe('DetailsStep (passo 2 di Stitch)', () => {
  it('mostra categorie, gravità, descrizione, anonimato e la CTA con la nota EcoPunti', () => {
    renderWithIntl(<Harness />);
    for (const name of [
      'Plastica e imballaggi',
      'RAEE elettronici',
      'Pericolosi/chimici',
      'Ingombranti/pneumatici',
      'Altro',
    ]) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
    for (const name of ['Bassa', 'Media', 'Critica']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('radio', { name: 'Media' })).toBeChecked();
    expect(screen.getByLabelText('Descrivi la situazione')).toHaveAttribute(
      'placeholder',
      'Descrivi la situazione (quantità, se è in sacchi o secchi, se blocca un sentiero…)',
    );
    expect(screen.getByRole('switch', { name: /Segnala in forma anonima/ })).not.toBeChecked();
    expect(
      screen.getByRole('button', { name: 'Invia al Comune e ai volontari' }),
    ).toBeInTheDocument();
    expect(screen.getByText('+50 EcoPunti alla verifica')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Correggi sulla mappa' })).toBeInTheDocument();
  });

  it('con la categoria "pericolosi" compare l\'avviso rosso fisso, con le altre no', async () => {
    renderWithIntl(<Harness />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByText('Pericolosi/chimici'));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Non toccare: ci pensa il Comune');

    await userEvent.click(screen.getByText('Plastica e imballaggi'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('chiama onSubmit con la CTA', async () => {
    const onSubmit = vi.fn();
    renderWithIntl(<Harness onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole('button', { name: 'Invia al Comune e ai volontari' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

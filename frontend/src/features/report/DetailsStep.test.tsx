import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReducer } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { DetailsStep } from './DetailsStep';
import { initialWizardState, type WizardState } from './model';
import { wizardReducer } from './wizard-reducer';

vi.mock('@/i18n/navigation', () => ({
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string | { pathname: string; query?: Record<string, string> };
    children: React.ReactNode;
  }) => (
    <a
      href={
        typeof href === 'string'
          ? href
          : `${href.pathname}?${new URLSearchParams(href.query).toString()}`
      }
      {...rest}
    >
      {children}
    </a>
  ),
}));

function Harness({
  onSubmit = () => {},
  submit = initialWizardState.submit,
}: {
  onSubmit?: () => void;
  submit?: WizardState['submit'];
}) {
  const [state, dispatch] = useReducer(wizardReducer, {
    ...initialWizardState,
    step: 'details',
    submit,
  });
  return <DetailsStep state={state} dispatch={dispatch} onSubmit={onSubmit} blocker={null} />;
}

beforeEach(() => {
  // GPS che non risponde mai: il test non dipende dalla posizione.
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
  });
});

describe('DetailsStep (passo 2 di Stitch)', () => {
  it('mostra categorie, gravità, descrizione e la CTA con la nota EcoPunti', () => {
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
    // Il backend non accetta segnalazioni anonime: nessun interruttore.
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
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

  it('con un 401 spiega che serve l\'accesso e porta ad Accedi', () => {
    renderWithIntl(<Harness submit={{ status: 'error', kind: 'unauthorized' }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('serve l\'accesso');
    // Dopo il login si torna alla pagina di partenza.
    expect(screen.getByRole('link', { name: 'Accedi' })).toHaveAttribute(
      'href',
      '/accedi?returnTo=%2Fsegnala',
    );
  });

  it('con un errore generico non propone il link di accesso', () => {
    renderWithIntl(<Harness submit={{ status: 'error', kind: 'generic' }} />);
    expect(screen.queryByRole('link', { name: 'Accedi' })).not.toBeInTheDocument();
  });
});

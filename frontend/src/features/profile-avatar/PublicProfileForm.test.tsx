import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { PublicProfileForm } from './PublicProfileForm';

describe('PublicProfileForm', () => {
  it('mostra il suggerimento sulla firma e le 12 scelte di avatar come gruppo radio', () => {
    renderWithIntl(<PublicProfileForm initial={{ display_name: null, avatar: 'seedling' }} onSave={vi.fn()} />);
    expect(screen.getByLabelText('Nome pubblico')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Comparirà come firma sulle tue segnalazioni. Non usare il cognome se preferisci restare riservato.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(12);
    expect(screen.getByRole('radio', { name: 'Germoglio' })).toBeChecked();
  });

  it('non salva un nome troppo corto e mostra l\'errore', async () => {
    const onSave = vi.fn();
    renderWithIntl(<PublicProfileForm initial={{ display_name: null, avatar: 'seedling' }} onSave={onSave} />);
    await userEvent.type(screen.getByLabelText('Nome pubblico'), 'A');
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('da 2 a 30');
  });

  it('salva nome (senza spazi ai lati) e avatar scelto', async () => {
    const onSave = vi.fn().mockResolvedValue(true);
    renderWithIntl(<PublicProfileForm initial={{ display_name: null, avatar: 'seedling' }} onSave={onSave} />);
    await userEvent.type(screen.getByLabelText('Nome pubblico'), '  Giulia  ');
    await userEvent.click(screen.getByRole('radio', { name: 'Volpe' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(onSave).toHaveBeenCalledWith({ display_name: 'Giulia', avatar: 'fox' });
  });
});

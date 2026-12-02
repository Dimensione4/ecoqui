import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { LanguageSwitch } from './LanguageSwitch';

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn() }),
}));

describe('LanguageSwitch', () => {
  it('è visibile ma disattivato, con tooltip "Presto disponibile"', () => {
    const { container } = renderWithIntl(<LanguageSwitch enabled={false} />);
    const select = screen.getByRole('combobox', { name: 'Lingua' });
    expect(select).toBeDisabled();
    expect(select).toHaveAccessibleDescription('Presto disponibile');
    expect(container.querySelector('[title="Presto disponibile"]')).not.toBeNull();
  });

  it('offre italiano e inglese, con italiano selezionato', () => {
    renderWithIntl(<LanguageSwitch enabled={false} />);
    expect(screen.getByRole('option', { name: 'Italiano' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toHaveValue('it');
  });

  it('quando il flag è acceso si può usare', () => {
    renderWithIntl(<LanguageSwitch enabled />);
    expect(screen.getByRole('combobox', { name: 'Lingua' })).toBeEnabled();
  });

  it('di default (flag spento) è disattivato', () => {
    renderWithIntl(<LanguageSwitch />);
    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});

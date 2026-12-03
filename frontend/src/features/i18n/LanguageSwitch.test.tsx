import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { LanguageSwitch } from './LanguageSwitch';

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn() }),
}));

const NOTICE = 'Presto disponibile in altre lingue';

describe('LanguageSwitch con il flag spento (bandiera)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('mostra un pulsante con la bandiera italiana e il nome accessibile "Lingua: italiano"', () => {
    const { container } = renderWithIntl(<LanguageSwitch enabled={false} />);
    expect(screen.getByRole('button', { name: 'Lingua: italiano' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
    // bandiera in SVG, non emoji
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.textContent).not.toContain('🇮🇹');
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it('di default (flag spento) mostra la bandiera', () => {
    renderWithIntl(<LanguageSwitch />);
    expect(screen.getByRole('button', { name: 'Lingua: italiano' })).toBeInTheDocument();
  });

  it('al tocco mostra l\'avviso in una regione aria-live polite', () => {
    const { container } = renderWithIntl(<LanguageSwitch enabled={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lingua: italiano' }));
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    expect(container.querySelector('[aria-live="polite"]')).toContainElement(
      screen.getByText(NOTICE),
    );
  });

  it('un secondo tocco sul pulsante lo richiude', () => {
    renderWithIntl(<LanguageSwitch enabled={false} />);
    const button = screen.getByRole('button', { name: 'Lingua: italiano' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("sparisce da solo dopo circa 3 secondi", () => {
    renderWithIntl(<LanguageSwitch enabled={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lingua: italiano' }));
    act(() => {
      vi.advanceTimersByTime(2900);
    });
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it('si chiude con Escape', () => {
    renderWithIntl(<LanguageSwitch enabled={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lingua: italiano' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it('si chiude toccando fuori, ma non toccando dentro', () => {
    renderWithIntl(<LanguageSwitch enabled={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lingua: italiano' }));
    fireEvent.pointerDown(screen.getByText(NOTICE));
    expect(screen.getByText(NOTICE)).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe('LanguageSwitch con il flag acceso (elenco)', () => {
  it('offre italiano e inglese, con italiano selezionato e abilitato', () => {
    renderWithIntl(<LanguageSwitch enabled />);
    const select = screen.getByRole('combobox', { name: 'Lingua' });
    expect(select).toBeEnabled();
    expect(select).toHaveValue('it');
    expect(screen.getByRole('option', { name: 'Italiano' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Lingua: italiano' })).toBeNull();
  });
});

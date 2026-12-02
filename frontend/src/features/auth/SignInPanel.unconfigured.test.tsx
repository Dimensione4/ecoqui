import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { SignInPanel } from './SignInPanel';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@/lib/auth/session', () => ({
  isAuthConfigured: false,
  getAuthProvider: () => null,
}));

describe('SignInPanel senza variabili OIDC', () => {
  it('disattiva il pulsante e spiega che l\'accesso non è ancora configurato, senza errori', () => {
    renderWithIntl(<SignInPanel returnTo="/" />);
    const button = screen.getByRole('button', { name: 'Accedi con Ecoqui ID' });
    expect(button).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Accesso non ancora configurato');
    expect(button).toHaveAccessibleDescription('Accesso non ancora configurato');
  });
});

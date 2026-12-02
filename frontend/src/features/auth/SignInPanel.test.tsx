import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { SignInPanel } from './SignInPanel';

const signIn = vi.fn(async () => {});

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/auth/session', () => ({
  isAuthConfigured: true,
  getAuthProvider: () => ({
    signIn,
    getUser: () => null,
    subscribe: () => () => {},
  }),
}));

describe('SignInPanel con OIDC configurato', () => {
  it('ha il pulsante "Accedi con Ecoqui ID" e nessun campo email/password', async () => {
    renderWithIntl(<SignInPanel returnTo="/segnala" />);
    expect(screen.queryByLabelText(/email|password/i)).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Accedi con Ecoqui ID' });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(signIn).toHaveBeenCalledWith({ returnTo: '/segnala' });
  });

  it('non mostra "Segnala senza account"', () => {
    renderWithIntl(<SignInPanel returnTo="/" />);
    expect(screen.queryByText(/senza account/i)).not.toBeInTheDocument();
  });
});

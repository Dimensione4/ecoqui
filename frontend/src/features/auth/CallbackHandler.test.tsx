import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { CallbackHandler } from './CallbackHandler';

const replace = vi.fn();
const completeSignIn = vi.fn<() => Promise<{ returnTo: string }>>();

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ replace }),
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@/lib/auth/session', () => ({
  getAuthProvider: () => ({ completeSignIn }),
}));

beforeEach(() => {
  replace.mockReset();
  completeSignIn.mockReset();
});

describe('CallbackHandler', () => {
  it('completa il login e torna alla pagina di partenza', async () => {
    completeSignIn.mockResolvedValue({ returnTo: '/segnala' });
    renderWithIntl(<CallbackHandler />);
    expect(screen.getByRole('status')).toHaveTextContent('Sto completando il tuo accesso');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/segnala'));
  });

  it('se il login fallisce mostra un messaggio chiaro e il link per riprovare', async () => {
    completeSignIn.mockRejectedValue(new Error('invalid_grant'));
    renderWithIntl(<CallbackHandler />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Accesso non riuscito');
    expect(screen.getByRole('link', { name: 'Torna ad Accedi' })).toHaveAttribute(
      'href',
      '/accedi',
    );
    expect(replace).not.toHaveBeenCalled();
  });
});

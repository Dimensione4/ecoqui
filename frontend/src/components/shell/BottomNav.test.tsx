import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { BottomNav, isActivePath } from './BottomNav';

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/segnala',
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe('BottomNav', () => {
  it('ha le quattro voci con etichetta esplicita', () => {
    renderWithIntl(<BottomNav />);
    const nav = screen.getByRole('navigation', { name: 'Navigazione principale' });
    expect(nav).toBeInTheDocument();
    for (const name of ['Mappa', 'Segnala', 'Attività', 'Profilo']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });

  it('marca la voce corrente con aria-current="page"', () => {
    renderWithIntl(<BottomNav />);
    expect(screen.getByRole('link', { name: 'Segnala' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Mappa' })).not.toHaveAttribute('aria-current');
  });

  it('isActivePath: la home è attiva solo sulla radice', () => {
    expect(isActivePath('/', '/')).toBe(true);
    expect(isActivePath('/segnala', '/')).toBe(false);
    expect(isActivePath('/segnalazioni/abc', '/segnala')).toBe(false);
    expect(isActivePath('/segnala/foto', '/segnala')).toBe(true);
  });
});

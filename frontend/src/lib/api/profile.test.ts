import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from './client';
import { createProfileApi, isValidDisplayName, publicProfileSchema } from './profile';

describe('isValidDisplayName', () => {
  it('accetta da 2 a 30 caratteri, spazi ai lati esclusi', () => {
    expect(isValidDisplayName('A')).toBe(false);
    expect(isValidDisplayName('  A  ')).toBe(false);
    expect(isValidDisplayName('Al')).toBe(true);
    expect(isValidDisplayName('x'.repeat(30))).toBe(true);
    expect(isValidDisplayName('x'.repeat(31))).toBe(false);
  });
});

describe('createProfileApi', () => {
  function setup(body: unknown) {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const api = createProfileApi(createApiClient({ baseUrl: 'http://api.test', getAccessToken: () => 'tok' }));
    return { api, fetchMock };
  }

  it('GET /v1/me/profile con il token', async () => {
    const { api, fetchMock } = setup({ display_name: null, avatar: 'seedling' });
    await expect(api.get()).resolves.toEqual({ display_name: null, avatar: 'seedling' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('http://api.test/v1/me/profile');
    expect((init as RequestInit).method ?? 'GET').toBe('GET');
    expect(JSON.stringify((init as RequestInit).headers)).toContain('Bearer tok');
  });

  it('PUT /v1/me/profile con corpo JSON ripulito', async () => {
    const { api, fetchMock } = setup({ display_name: 'Giulia', avatar: 'fox' });
    await api.update({ display_name: ' Giulia ', avatar: 'fox' });
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init as RequestInit).method).toBe('PUT');
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ display_name: 'Giulia', avatar: 'fox' });
  });

  it('lo schema rifiuta risposte senza avatar', () => {
    expect(publicProfileSchema.safeParse({ display_name: 'x' }).success).toBe(false);
  });
});

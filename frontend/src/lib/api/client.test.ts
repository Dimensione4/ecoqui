import { describe, expect, it, vi } from 'vitest';
import { buildUrl, createApiClient } from './client';
import { ApiError, isApiError } from './errors';
import { createReportsApi, isSafeReportId } from './reports';
import { nearbyReportsSchema, reportSchema } from './schemas';

const SAMPLE = {
  id: 'abc123',
  status: 'submitted',
  location: { lat: 45.5126, lon: 9.6366 },
  submitted_at: '2026-12-02T10:00:00Z',
  updated_at: '2026-12-02T10:05:00+00:00',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function clientWith(fetchMock: ReturnType<typeof vi.fn>) {
  return createApiClient({
    baseUrl: 'http://api.test/',
    fetch: fetchMock as unknown as typeof fetch,
  });
}

describe('schemi Zod', () => {
  it('applica i valori di default a una segnalazione minima', () => {
    const report = reportSchema.parse(SAMPLE);
    expect(report.description).toBe('');
    expect(report.photo_urls).toEqual([]);
    expect(report.classification).toBeNull();
    expect(report.advice).toBeNull();
    expect(report.confirmations).toBe(0);
  });

  it('rifiuta stati, categorie e coordinate non valide', () => {
    expect(reportSchema.safeParse({ ...SAMPLE, status: 'boh' }).success).toBe(false);
    expect(reportSchema.safeParse({ ...SAMPLE, location: { lat: 100, lon: 0 } }).success).toBe(
      false,
    );
    expect(
      reportSchema.safeParse({
        ...SAMPLE,
        classification: {
          category: 'plutonio',
          confidence: 0.5,
          volume: 'small',
          packaging: 'loose',
        },
      }).success,
    ).toBe(false);
  });

  it('accetta una classificazione e un consiglio completi', () => {
    const parsed = reportSchema.parse({
      ...SAMPLE,
      classification: {
        category: 'plastic',
        confidence: 0.9,
        volume: 'small',
        packaging: 'bagged',
      },
      advice: {
        destination: 'door_to_door',
        citizen_can_handle: true,
        i18n_key: 'disposal.plastic',
        safety_notes: ['safety.gloves'],
      },
      priority: 42,
    });
    expect(parsed.classification?.needs_human_review).toBe(false);
    expect(parsed.advice?.safety_notes).toEqual(['safety.gloves']);
  });
});

describe('createApiClient', () => {
  it("compone l'URL con i parametri (anche liste) e salta gli undefined", () => {
    const url = buildUrl('http://api.test/', '/v1/reports', {
      lat: 45.5,
      status: ['submitted', 'verified'],
      limit: undefined,
    });
    expect(url).toBe('http://api.test/v1/reports?lat=45.5&status=submitted&status=verified');
  });

  it('valida la risposta con lo schema Zod', async () => {
    const fetchMock = vi.fn(async () => json({ items: [SAMPLE] }));
    const data = await clientWith(fetchMock).request('/v1/reports', nearbyReportsSchema);
    expect(data.items).toHaveLength(1);
    expect(data.items[0]?.id).toBe('abc123');
  });

  it('traduce la busta { error: { code, message } } in ApiError', async () => {
    const fetchMock = vi.fn(async () =>
      json({ error: { code: 'report.photo_required', message: 'Serve almeno una foto' } }, 422),
    );
    const error = await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e);
    expect(isApiError(error)).toBe(true);
    expect(error).toMatchObject({
      status: 422,
      code: 'report.photo_required',
      message: 'Serve almeno una foto',
    });
  });

  it('con un errore senza busta usa un codice generico', async () => {
    const fetchMock = vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 }));
    const error = (await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(502);
    expect(error.code).toBe('http_error');
  });

  it('una risposta che non rispetta lo schema è invalid_response', async () => {
    const fetchMock = vi.fn(async () => json({ items: [{ id: 1 }] }));
    const error = (await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe('invalid_response');
  });

  it('un errore di rete diventa network_error', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const error = (await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e)) as ApiError;
    expect(error.isNetwork).toBe(true);
    expect(error.status).toBe(0);
  });
});

describe('API segnalazioni', () => {
  it('listNearby manda lat, lon e raggio', async () => {
    const fetchMock = vi.fn(async () => json({ items: [] }));
    const api = createReportsApi(clientWith(fetchMock));
    await api.listNearby({ center: { lat: 45.5126, lon: 9.6366 }, radiusM: 3000 });
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain('/v1/reports?');
    expect(calledUrl).toContain('lat=45.5126');
    expect(calledUrl).toContain('lon=9.6366');
    expect(calledUrl).toContain('radius_m=3000');
  });

  it('get rifiuta id che non sono sicuri da mettere in un percorso', async () => {
    const fetchMock = vi.fn(async () => json(SAMPLE));
    const api = createReportsApi(clientWith(fetchMock));
    await expect(api.get('../admin')).rejects.toBeInstanceOf(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(isSafeReportId('abc-123_X')).toBe(true);
    expect(isSafeReportId('a/b')).toBe(false);
    expect(isSafeReportId('')).toBe(false);
  });

  it('create invia un multipart con foto e campi', async () => {
    const fetchMock = vi.fn(async () => json(SAMPLE, 201));
    const api = createReportsApi(clientWith(fetchMock));
    const photo = new File(['x'], 'foto.webp', { type: 'image/webp' });
    await api.create({
      photos: [photo],
      location: { lat: 45.5, lon: 9.6 },
      categoryHint: 'plastic',
      severity: 'critical',
      description: '  tanti sacchi  ',
      anonymous: true,
    });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe('POST');
    const form = init.body as FormData;
    expect(form.getAll('photos')).toHaveLength(1);
    expect(form.get('lat')).toBe('45.5');
    expect(form.get('category_hint')).toBe('plastic');
    expect(form.get('severity')).toBe('critical');
    expect(form.get('description')).toBe('tanti sacchi');
    expect(form.get('anonymous')).toBe('true');
    // il Content-Type multipart (con boundary) lo imposta il browser
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });
});

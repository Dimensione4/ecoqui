import { describe, expect, it, vi } from 'vitest';
import { createCentresApi, collectionCentresSchema } from './centres';
import { buildUrl, createApiClient } from './client';
import { ApiError, isApiError } from './errors';
import { clampRadius, createReportsApi, isSafeReportId, resolveApiUrl } from './reports';
import { nearbyReportsSchema, reportSchema } from './schemas';

/**
 * Payload copiato dalla forma esatta di `ReportOut` del backend (schemas.py + presenters.py),
 * come lo vede un cittadino: posizione arrotondata, nessun reporter_id/assignee_id.
 */
const REPORT_OUT = {
  id: 'abc123',
  status: 'verified',
  location: { lat: 45.513, lon: 9.637, precise: false },
  description: 'Tre sacchi neri accanto alla roggia',
  photo_urls: ['/v1/photos/reports/abc123/0.webp'],
  after_photo_url: null,
  classification: {
    category: 'plastic',
    confidence: 0.87,
    volume: 'medium',
    packaging: 'bagged',
    labels: ['bag', 'plastic bottle'],
    by_human: false,
    needs_human_review: false,
    model_version: 'stub-1',
  },
  needs_human_review: false,
  is_hazardous: false,
  priority: 42,
  advice: {
    destination: 'door_to_door',
    citizen_can_handle: true,
    i18n_key: 'disposal.plastic',
    safety_notes: ['safety.gloves'],
  },
  confirmations: 2,
  submitted_at: '2026-12-02T10:00:00Z',
  updated_at: '2026-12-02T10:05:00+00:00',
  cleaned_at: null,
  rejection_reason: null,
  is_mine: false,
  confirmed_by_me: false,
  assigned_to_me: false,
  reporter_id: null,
  assignee_id: null,
};

/** Variante minima: tutto ciò che è nullable vale null (segnalazione appena inviata). */
const SAMPLE = {
  ...REPORT_OUT,
  status: 'submitted',
  description: '',
  photo_urls: [],
  classification: null,
  advice: null,
  priority: null,
  confirmations: 0,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

function mockFetch(respond: () => Response | Promise<Response>): FetchMock {
  return vi.fn<typeof fetch>(async () => respond());
}

function clientWith(fetchMock: FetchMock) {
  return createApiClient({ baseUrl: 'http://api.test/', fetch: fetchMock });
}

function lastCall(fetchMock: FetchMock): { url: string; init: RequestInit } {
  const call = fetchMock.mock.calls[0];
  if (!call) throw new Error('fetch non chiamata');
  return { url: String(call[0]), init: call[1] ?? {} };
}

describe('schemi Zod', () => {
  it('fa il parse di un payload ReportOut completo', () => {
    const report = reportSchema.parse(REPORT_OUT);
    expect(report.location).toEqual({ lat: 45.513, lon: 9.637, precise: false });
    expect(report.photo_urls).toEqual(['/v1/photos/reports/abc123/0.webp']);
    expect(report.classification?.labels).toEqual(['bag', 'plastic bottle']);
    expect(report.classification?.model_version).toBe('stub-1');
    expect(report.advice?.safety_notes).toEqual(['safety.gloves']);
    expect(report.priority).toBe(42);
    expect(report.reporter_id).toBeNull();
  });

  it('legge reporter e summary quando ci sono', () => {
    const report = reportSchema.parse({
      ...REPORT_OUT,
      reporter: { display_name: 'Marta', avatar: 'fox' },
      classification: { ...REPORT_OUT.classification, summary: 'Tre sacchi neri vicino alla roggia' },
    });
    expect(report.reporter).toEqual({ display_name: 'Marta', avatar: 'fox' });
    expect(report.classification?.summary).toBe('Tre sacchi neri vicino alla roggia');
  });

  it('senza reporter/summary (backend vecchio) usa i valori di ripiego', () => {
    const report = reportSchema.parse(REPORT_OUT);
    expect(report.reporter).toEqual({ display_name: 'Un cittadino', avatar: 'seedling' });
    expect(report.classification?.summary).toBeNull();
  });

  it('avatar sconosciuto → seedling, nome vuoto → "Un cittadino", summary null resta null', () => {
    const report = reportSchema.parse({
      ...REPORT_OUT,
      reporter: { display_name: '  ', avatar: 'dragon' },
      classification: { ...REPORT_OUT.classification, summary: null },
    });
    expect(report.reporter).toEqual({ display_name: 'Un cittadino', avatar: 'seedling' });
    expect(report.classification?.summary).toBeNull();
    expect(reportSchema.parse({ ...REPORT_OUT, reporter: null }).reporter.avatar).toBe('seedling');
  });

  it('accetta i campi nullable a null e le viste riservate al Comune', () => {
    expect(reportSchema.parse(SAMPLE).classification).toBeNull();
    const authority = reportSchema.parse({
      ...REPORT_OUT,
      status: 'cleaned',
      location: { lat: 45.51263, lon: 9.63661, precise: true },
      after_photo_url: '/v1/photos/reports/abc123/after.webp',
      cleaned_at: '2026-12-03T08:00:00Z',
      is_mine: true,
      assigned_to_me: true,
      reporter_id: 'user-1',
      assignee_id: 'user-2',
    });
    expect(authority.location.precise).toBe(true);
    expect(authority.reporter_id).toBe('user-1');
    expect(authority.after_photo_url).toBe('/v1/photos/reports/abc123/after.webp');
  });

  it('rifiuta un payload a cui manca un campo del contratto', () => {
    const incomplete: Partial<typeof REPORT_OUT> = { ...REPORT_OUT };
    delete incomplete.is_mine;
    expect(reportSchema.safeParse(incomplete).success).toBe(false);
    expect(reportSchema.safeParse({ ...REPORT_OUT, location: { lat: 1, lon: 2 } }).success).toBe(
      false,
    );
  });

  it('rifiuta stati, categorie e coordinate non valide', () => {
    expect(reportSchema.safeParse({ ...REPORT_OUT, status: 'boh' }).success).toBe(false);
    expect(
      reportSchema.safeParse({ ...REPORT_OUT, location: { lat: 100, lon: 0, precise: false } })
        .success,
    ).toBe(false);
    expect(
      reportSchema.safeParse({
        ...REPORT_OUT,
        classification: { ...REPORT_OUT.classification, category: 'plutonio' },
      }).success,
    ).toBe(false);
  });
});

describe('createApiClient', () => {
  it('manda Authorization: Bearer se c\'è un token (anche asincrono)', async () => {
    const fetchMock = mockFetch(() => json({ items: [] }));
    const client = createApiClient({
      baseUrl: 'http://api.test/',
      fetch: fetchMock,
      getAccessToken: async () => 'tok.en.123',
    });
    await client.request('/v1/reports/nearby', nearbyReportsSchema);
    const headers = lastCall(fetchMock).init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer tok.en.123');
  });

  it('senza token non manda Authorization', async () => {
    const fetchMock = mockFetch(() => json({ items: [] }));
    const client = createApiClient({
      baseUrl: 'http://api.test/',
      fetch: fetchMock,
      getAccessToken: () => null,
    });
    await client.request('/v1/reports/nearby', nearbyReportsSchema);
    const headers = lastCall(fetchMock).init.headers as Record<string, string>;
    expect('Authorization' in headers).toBe(false);
  });

  it('un 401 diventa un ApiError con isUnauthorized', async () => {
    const fetchMock = mockFetch(() =>
      json({ error: { code: 'auth.required', message: 'Accesso richiesto' } }, 401),
    );
    const error = (await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e)) as ApiError;
    expect(error.isUnauthorized).toBe(true);
  });

  it("compone l'URL con i parametri (anche liste) e salta gli undefined", () => {
    const url = buildUrl('http://api.test/', '/v1/reports', {
      lat: 45.5,
      status: ['submitted', 'verified'],
      limit: undefined,
    });
    expect(url).toBe('http://api.test/v1/reports?lat=45.5&status=submitted&status=verified');
  });

  it('valida la risposta con lo schema Zod', async () => {
    const fetchMock = mockFetch(() => json({ items: [REPORT_OUT] }));
    const data = await clientWith(fetchMock).request('/v1/reports', nearbyReportsSchema);
    expect(data.items).toHaveLength(1);
    expect(data.items[0]?.id).toBe('abc123');
  });

  it('traduce la busta { error: { code, message } } in ApiError', async () => {
    const fetchMock = mockFetch(() =>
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
    const fetchMock = mockFetch(() => new Response('<html>Bad gateway</html>', { status: 502 }));
    const error = (await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(502);
    expect(error.code).toBe('http_error');
  });

  it('una risposta che non rispetta lo schema è invalid_response', async () => {
    const fetchMock = mockFetch(() => json({ items: [{ id: 1 }] }));
    const error = (await clientWith(fetchMock)
      .request('/v1/reports', nearbyReportsSchema)
      .catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe('invalid_response');
  });

  it('un errore di rete diventa network_error', async () => {
    const fetchMock = mockFetch(() => {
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
  it('listNearby chiama GET /v1/reports/nearby con lat, lon, raggio, stati e limite', async () => {
    const fetchMock = mockFetch(() => json({ items: [] }));
    const api = createReportsApi(clientWith(fetchMock));
    await api.listNearby({
      center: { lat: 45.5126, lon: 9.6366 },
      radiusM: 3000,
      statuses: ['submitted', 'verified'],
      limit: 50,
    });
    const { url, init } = lastCall(fetchMock);
    expect(init.method).toBe('GET');
    expect(url.startsWith('http://api.test/v1/reports/nearby?')).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get('lat')).toBe('45.5126');
    expect(params.get('lon')).toBe('9.6366');
    expect(params.get('radius_m')).toBe('3000');
    expect(params.getAll('status')).toEqual(['submitted', 'verified']);
    expect(params.get('limit')).toBe('50');
  });

  it('listNearby porta il raggio tra 250 m e 25 km', async () => {
    const radiusSent = async (radiusM: number) => {
      const fetchMock = mockFetch(() => json({ items: [] }));
      await createReportsApi(clientWith(fetchMock)).listNearby({
        center: { lat: 45.5, lon: 9.6 },
        radiusM,
      });
      return new URL(lastCall(fetchMock).url).searchParams.get('radius_m');
    };
    expect(await radiusSent(50)).toBe('250');
    expect(await radiusSent(3000)).toBe('3000');
    expect(await radiusSent(100_000)).toBe('25000');
    expect(clampRadius(Number.NaN)).toBe(250);
  });

  it('get rifiuta id che non sono sicuri da mettere in un percorso', async () => {
    const fetchMock = mockFetch(() => json(REPORT_OUT));
    const api = createReportsApi(clientWith(fetchMock));
    await expect(api.get('../admin')).rejects.toBeInstanceOf(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(isSafeReportId('abc-123_X')).toBe(true);
    expect(isSafeReportId('a/b')).toBe(false);
    expect(isSafeReportId('')).toBe(false);
  });

  it('create invia accuracy_m solo se c\'è (GPS) e lo omette se messo a mano', async () => {
    const send = async (accuracyM: number | null | undefined) => {
      const fetchMock = mockFetch(() => json(REPORT_OUT, 201));
      await createReportsApi(clientWith(fetchMock)).create({
        photos: [new File(['x'], 'foto.webp', { type: 'image/webp' })],
        location: { lat: 45.5, lon: 9.6 },
        categoryHint: 'plastic',
        severity: 'low',
        description: '',
        accuracyM,
      });
      return (lastCall(fetchMock).init.body as FormData).get('accuracy_m');
    };
    expect(await send(4.3)).toBe('4.3');
    expect(await send(null)).toBeNull();
    expect(await send(undefined)).toBeNull();
  });

  it('il Report accetta accuracy_m numerico, null o assente', () => {
    expect(reportSchema.parse({ ...REPORT_OUT, accuracy_m: 3.2 }).accuracy_m).toBe(3.2);
    expect(reportSchema.parse({ ...REPORT_OUT, accuracy_m: null }).accuracy_m).toBeNull();
    expect(reportSchema.parse(REPORT_OUT).accuracy_m).toBeUndefined();
  });

  it('create invia un multipart con foto e campi', async () => {
    const fetchMock = mockFetch(() => json(REPORT_OUT, 201));
    const api = createReportsApi(clientWith(fetchMock));
    const photo = new File(['x'], 'foto.webp', { type: 'image/webp' });
    await api.create({
      photos: [photo],
      location: { lat: 45.5, lon: 9.6 },
      categoryHint: 'plastic',
      severity: 'critical',
      description: '  tanti sacchi  ',
    });
    const { url, init } = lastCall(fetchMock);
    expect(url).toBe('http://api.test/v1/reports');
    expect(init.method).toBe('POST');
    const form = init.body as FormData;
    expect(form.getAll('photos')).toHaveLength(1);
    expect(form.get('lat')).toBe('45.5');
    expect(form.get('lon')).toBe('9.6');
    expect(form.get('description')).toBe('tanti sacchi');
    // Non ancora letti dal backend (TODO nel client): il contratto è pronto. Niente `anonymous`.
    expect(form.get('category_hint')).toBe('plastic');
    expect(form.get('severity')).toBe('critical');
    expect(form.get('anonymous')).toBeNull();
    // il Content-Type multipart (con boundary) lo imposta il browser
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined();
  });

  const simpleActions: ['confirm' | 'takeCharge' | 'release' | 'close', string][] = [
    ['confirm', 'confirm'],
    ['takeCharge', 'take-charge'],
    ['release', 'release'],
    ['close', 'close'],
  ];
  it.each(simpleActions)('%s fa POST su /{id}/%s', async (method, segment) => {
    const fetchMock = mockFetch(() => json(REPORT_OUT));
    const api = createReportsApi(clientWith(fetchMock));
    const report = await api[method]('abc123');
    const { url, init } = lastCall(fetchMock);
    expect(url).toBe(`http://api.test/v1/reports/abc123/${segment}`);
    expect(init.method).toBe('POST');
    expect(report.id).toBe('abc123');
  });

  it('markCleaned manda la foto nel campo "photo"', async () => {
    const fetchMock = mockFetch(() => json(REPORT_OUT));
    const api = createReportsApi(clientWith(fetchMock));
    await api.markCleaned('abc123', new File(['x'], 'dopo.webp', { type: 'image/webp' }));
    const { url, init } = lastCall(fetchMock);
    expect(url).toBe('http://api.test/v1/reports/abc123/cleaned');
    expect((init.body as FormData).getAll('photo')).toHaveLength(1);
  });

  it('reclassify manda { category, volume, packaging } in JSON', async () => {
    const fetchMock = mockFetch(() => json(REPORT_OUT));
    const api = createReportsApi(clientWith(fetchMock));
    await api.reclassify('abc123', { category: 'weee', volume: 'large', packaging: 'loose' });
    const { url, init } = lastCall(fetchMock);
    expect(url).toBe('http://api.test/v1/reports/abc123/classification');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      category: 'weee',
      volume: 'large',
      packaging: 'loose',
    });
  });

  it('reject manda { reason } in JSON', async () => {
    const fetchMock = mockFetch(() => json(REPORT_OUT));
    const api = createReportsApi(clientWith(fetchMock));
    await api.reject('abc123', 'Non è un rifiuto abbandonato');
    const { url, init } = lastCall(fetchMock);
    expect(url).toBe('http://api.test/v1/reports/abc123/reject');
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Non è un rifiuto abbandonato' });
  });

  it('le azioni rifiutano id non sicuri senza chiamare la rete', async () => {
    const fetchMock = mockFetch(() => json(REPORT_OUT));
    const api = createReportsApi(clientWith(fetchMock));
    await expect(api.confirm('../x')).rejects.toBeInstanceOf(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resolveApiUrl rende assoluti i percorsi delle foto', () => {
    expect(resolveApiUrl('http://api.test/', '/v1/photos/a.webp')).toBe(
      'http://api.test/v1/photos/a.webp',
    );
    expect(resolveApiUrl('http://api.test', 'https://cdn.test/a.webp')).toBe(
      'https://cdn.test/a.webp',
    );
  });
});

describe('API centri di raccolta', () => {
  const PAYLOAD = {
    municipality: { code: '016026', name: 'Bariano' },
    centres: [
      {
        id: 'c1',
        name: 'Ecocentro di Bariano',
        municipality_name: 'Bariano',
        address: 'Via Roma 1',
        location: { lat: 45.518, lon: 9.701 },
        distance_m: 180.5,
        opening_hours: [{ weekday: 1, opens: '08:00', closes: '12:00' }],
        opening_hours_raw: null,
        open_now: true,
        source: { name: 'Comune di Bariano', url: 'https://example.org/ecocentro' },
        verified_on: '2026-12-03',
      },
    ],
  };

  it('findNear chiama GET /v1/collection-centres con lat, lon e raggio (limitato a 25 km)', async () => {
    const fetchMock = mockFetch(() => json(PAYLOAD));
    const data = await createCentresApi(clientWith(fetchMock)).findNear(
      { lat: 45.517, lon: 9.7 },
      { radiusM: 99_000 },
    );
    const { url } = lastCall(fetchMock);
    const params = new URL(url).searchParams;
    expect(new URL(url).pathname).toBe('/v1/collection-centres');
    expect(params.get('lat')).toBe('45.517');
    expect(params.get('radius_m')).toBe('25000');
    expect(data.municipality?.name).toBe('Bariano');
    expect(data.centres[0]?.open_now).toBe(true);
  });

  it('accetta municipality null e centri senza campi facoltativi', () => {
    const parsed = collectionCentresSchema.parse({
      municipality: null,
      centres: [
        {
          id: 'c2',
          name: 'Isola ecologica',
          location: { lat: 45, lon: 9 },
          distance_m: 10,
          opening_hours: [],
          open_now: false,
          source: { name: 'OpenStreetMap' },
        },
      ],
    });
    expect(parsed.municipality).toBeNull();
    expect(parsed.centres[0]?.address).toBeUndefined();
  });

  it('un 404 (backend senza endpoint) arriva come ApiError con isNotFound', async () => {
    const fetchMock = mockFetch(() => json({ error: { code: 'not_found', message: 'x' } }, 404));
    await expect(
      createCentresApi(clientWith(fetchMock)).findNear({ lat: 45, lon: 9 }),
    ).rejects.toMatchObject({ status: 404, isNotFound: true });
  });
});

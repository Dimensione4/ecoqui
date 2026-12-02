import type { z } from 'zod';
import { ApiError } from './errors';
import { errorEnvelopeSchema } from './schemas';

export type Query = Record<string, string | number | boolean | readonly string[] | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: BodyInit | null;
  json?: unknown;
  signal?: AbortSignal | undefined;
  headers?: Record<string, string>;
  /** Opzioni di fetch lato server (cache di Next). */
  cache?: RequestCache;
}

export interface ApiClient {
  request<T>(path: string, schema: z.ZodType<T>, options?: RequestOptions): Promise<T>;
}

export interface ApiClientConfig {
  baseUrl: string;
  fetch?: typeof fetch;
  /**
   * Restituisce il token di accesso, se c'è. Con un token il client manda
   * `Authorization: Bearer <token>`; senza, la richiesta parte anonima (le letture sono pubbliche).
   */
  getAccessToken?: () => string | null | Promise<string | null>;
}

export function buildUrl(baseUrl: string, path: string, query?: Query): string {
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined) continue;
    if (typeof value === 'object') {
      for (const item of value) url.searchParams.append(key, item);
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function parseError(response: Response): Promise<ApiError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }
  const parsed = errorEnvelopeSchema.safeParse(payload);
  if (parsed.success) {
    return new ApiError(response.status, parsed.data.error.code, parsed.data.error.message);
  }
  return new ApiError(response.status, 'http_error', `Richiesta non riuscita (${response.status})`);
}

export function createApiClient({
  baseUrl,
  fetch: fetchImpl,
  getAccessToken,
}: ApiClientConfig): ApiClient {
  return {
    async request<T>(path: string, schema: z.ZodType<T>, options: RequestOptions = {}) {
      const doFetch = fetchImpl ?? fetch;
      const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
      const token = (await getAccessToken?.()) ?? null;
      // Un header già passato dal chiamante ha la precedenza.
      if (token && !('Authorization' in headers)) headers.Authorization = `Bearer ${token}`;
      let body = options.body ?? null;
      if (options.json !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(options.json);
      }

      let response: Response;
      try {
        response = await doFetch(buildUrl(baseUrl, path, options.query), {
          method: options.method ?? 'GET',
          headers,
          body,
          signal: options.signal ?? null,
          ...(options.cache ? { cache: options.cache } : {}),
        });
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        throw new ApiError(0, 'network_error', 'Impossibile contattare il server');
      }

      if (!response.ok) throw await parseError(response);

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new ApiError(response.status, 'invalid_response', 'Risposta non in formato JSON');
      }
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        throw new ApiError(response.status, 'invalid_response', 'Risposta del server non valida');
      }
      return parsed.data;
    },
  };
}

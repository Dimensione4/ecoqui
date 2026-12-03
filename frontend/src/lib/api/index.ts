import { tokenStore } from '@/lib/auth/token-store';
import { publicConfig } from '@/lib/config';
import { createApiClient } from './client';
import { createProfileApi } from './profile';
import { createReportsApi } from './reports';

export * from './client';
export * from './errors';
export * from './profile';
export * from './reports';
export * from './schemas';

/** Client per il browser: usa l'URL pubblico dell'API. */
export const browserReportsApi = createReportsApi(
  createApiClient({ baseUrl: publicConfig.apiUrl, getAccessToken: () => tokenStore.get() }),
);

/** Profilo pubblico (nome e avatar) dell'utente collegato. */
export const browserProfileApi = createProfileApi(
  createApiClient({ baseUrl: publicConfig.apiUrl, getAccessToken: () => tokenStore.get() }),
);

/** Client per il rendering sul server: può usare un host interno (API_INTERNAL_URL). */
export function createServerReportsApi() {
  const baseUrl = process.env.API_INTERNAL_URL?.trim() || publicConfig.apiUrl;
  return createReportsApi(createApiClient({ baseUrl }));
}

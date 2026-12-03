import { tokenStore } from '@/lib/auth/token-store';
import { publicConfig } from '@/lib/config';
import { createApiClient } from './client';
import { createCentresApi } from './centres';
import { createProfileApi } from './profile';
import { createReportsApi } from './reports';

export * from './centres';
export * from './client';
export * from './errors';
export * from './profile';
export * from './reports';
export * from './schemas';

const browserClient = createApiClient({
  baseUrl: publicConfig.apiUrl,
  getAccessToken: () => tokenStore.get(),
});

/** Client per il browser: usa l'URL pubblico dell'API. */
export const browserReportsApi = createReportsApi(browserClient);
/** Centri di raccolta (endpoint pubblico). */
export const browserCentresApi = createCentresApi(browserClient);

/** Profilo pubblico (nome e avatar) dell'utente collegato. */
export const browserProfileApi = createProfileApi(browserClient);

/** Client per il rendering sul server: può usare un host interno (API_INTERNAL_URL). */
export function createServerReportsApi() {
  const baseUrl = process.env.API_INTERNAL_URL?.trim() || publicConfig.apiUrl;
  return createReportsApi(createApiClient({ baseUrl }));
}

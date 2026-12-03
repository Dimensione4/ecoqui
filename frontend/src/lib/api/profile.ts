import { z } from 'zod';
import type { ApiClient } from './client';

/** Nome pubblico: la firma che compare sulle segnalazioni. */
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 30;

/** GET/PUT /v1/me/profile. `avatar` è una chiave di features/profile-avatar (contratto con il backend). */
export const publicProfileSchema = z.object({
  display_name: z.string().nullable(),
  avatar: z.string(),
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

export function isValidDisplayName(value: string): boolean {
  const length = [...value.trim()].length;
  return length >= DISPLAY_NAME_MIN && length <= DISPLAY_NAME_MAX;
}

export function createProfileApi(client: ApiClient) {
  return {
    get(signal?: AbortSignal): Promise<PublicProfile> {
      return client.request('/v1/me/profile', publicProfileSchema, { signal });
    },
    update(profile: PublicProfile, signal?: AbortSignal): Promise<PublicProfile> {
      return client.request('/v1/me/profile', publicProfileSchema, {
        method: 'PUT',
        json: { display_name: profile.display_name?.trim() ?? null, avatar: profile.avatar },
        signal,
      });
    },
  };
}

export const MAX_PROFILE_PHOTO_BYTES = 512 * 1024;
export const MAX_PROFILE_PHOTO_DIMENSION = 512;
export const MAX_PROFILE_PHOTO_SOURCE_BYTES = 10 * 1024 * 1024;
export const PROFILE_PHOTO_CONTENT_TYPE = 'image/png' as const;

export type SaveProfilePhotoResponse = { saved: true };
export type RemoveProfilePhotoResponse = { removed: true };
export type ProfilePhotoAvailabilityResponse = { available: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readProfilePhotoAvailabilityResponse(value: unknown): ProfilePhotoAvailabilityResponse | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value.available !== 'boolean') return null;
  return { available: value.available };
}

export function readProfilePhotoActionResponse(
  value: unknown,
  action: 'saved' | 'removed',
): SaveProfilePhotoResponse | RemoveProfilePhotoResponse | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !Object.hasOwn(value, action) || value[action] !== true) {
    return null;
  }
  return action === 'saved' ? { saved: true } : { removed: true };
}

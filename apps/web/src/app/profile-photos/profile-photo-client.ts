import {
  MAX_PROFILE_PHOTO_BYTES,
  readProfilePhotoActionResponse,
} from '../../../../../packages/contracts/profile-photos';
import { notifyProfilePhotoChanged } from './profile-photo-events';

export class ProfilePhotoRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ProfilePhotoRequestError';
    this.status = status;
  }
}

async function actionRequest(action: 'saved' | 'removed', image?: Blob): Promise<void> {
  const method = action === 'saved' ? 'PUT' : 'DELETE';
  let response: Response;
  try {
    response = await fetch('/api/profile-photos/me', {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: image ? { 'Content-Type': 'application/octet-stream' } : undefined,
      body: image,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ProfilePhotoRequestError(
      action === 'removed'
        ? 'The profile photo could not be removed. Try again shortly.'
        : 'The profile photo could not be saved. Try again shortly.',
      0,
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new ProfilePhotoRequestError('The profile photo service returned an unexpected response.', 502);
  }

  if (!response.ok) {
    const fallbackMessage = action === 'removed'
      ? 'The profile photo could not be removed. Try again.'
      : 'The profile photo could not be saved. Try again.';
    const message = typeof payload === 'object' && payload !== null && 'message' in payload &&
      typeof payload.message === 'string'
      ? payload.message
      : fallbackMessage;
    throw new ProfilePhotoRequestError(message, response.status);
  }

  if (!readProfilePhotoActionResponse(payload, action)) {
    throw new ProfilePhotoRequestError('The profile photo service returned an unexpected response.', 502);
  }
}

export async function saveProfilePhoto(userId: string, image: Blob): Promise<void> {
  if (image.size < 1 || image.size > MAX_PROFILE_PHOTO_BYTES || image.type !== 'image/png') {
    throw new ProfilePhotoRequestError('The prepared image is not a valid profile photo.', 400);
  }
  await actionRequest('saved', image);
  notifyProfilePhotoChanged(userId);
}

export async function removeProfilePhoto(userId: string): Promise<void> {
  await actionRequest('removed');
  notifyProfilePhotoChanged(userId);
}

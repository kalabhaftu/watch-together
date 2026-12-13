import { invoke } from '@tauri-apps/api/core';
import {
  MAX_PROFILE_PHOTO_BYTES,
  PROFILE_PHOTO_CONTENT_TYPE,
  readProfilePhotoActionResponse,
} from '../../../packages/contracts/profile-photos';
import { notifyDesktopProfilePhotoAccessChanged } from './desktop-profile-photo-events';

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export class DesktopProfilePhotoError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'DesktopProfilePhotoError';
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requestStatus(error: unknown): number | null {
  if (!isRecord(error)) return null;
  return typeof error.status === 'number' && Number.isInteger(error.status) ? error.status : null;
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= PNG_SIGNATURE.length && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

function readPhotoBytes(value: unknown): Uint8Array | null {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PROFILE_PHOTO_BYTES) {
    throw new DesktopProfilePhotoError('The profile photo service returned invalid image data.');
  }
  if (!value.every((byte) => typeof byte === 'number' && Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
    throw new DesktopProfilePhotoError('The profile photo service returned invalid image data.');
  }

  const bytes = Uint8Array.from(value);
  if (!isPng(bytes)) throw new DesktopProfilePhotoError('The profile photo service returned invalid image data.');
  return bytes;
}

function readActionResponse(value: unknown, action: 'saved' | 'removed'): void {
  if (!readProfilePhotoActionResponse(value, action)) {
    throw new DesktopProfilePhotoError('The profile photo service returned an unexpected response.');
  }
}

export async function getDesktopProfilePhoto(accountId: string, targetUserId = accountId): Promise<Uint8Array | null> {
  try {
    const command = targetUserId === accountId ? 'desktop_get_profile_photo' : 'desktop_get_visible_profile_photo';
    const args = targetUserId === accountId ? { accountId } : { accountId, targetUserId };
    return readPhotoBytes(await invoke<unknown>(command, args));
  } catch (error) {
    if (error instanceof DesktopProfilePhotoError) throw error;
    const status = requestStatus(error);
    throw new DesktopProfilePhotoError(
      status === 401 ? 'Your desktop session expired. Sign in again to continue.' : 'The profile photo could not be loaded.',
      status,
    );
  }
}

export async function saveDesktopProfilePhoto(accountId: string, image: Blob): Promise<Uint8Array> {
  if (image.type !== PROFILE_PHOTO_CONTENT_TYPE || image.size < 1 || image.size > MAX_PROFILE_PHOTO_BYTES) {
    throw new DesktopProfilePhotoError('The prepared image is not a valid profile photo.');
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  if (!isPng(bytes)) throw new DesktopProfilePhotoError('The prepared image is not a valid PNG.');

  try {
    const response = await invoke<unknown>('desktop_save_profile_photo', {
      accountId,
      image: Array.from(bytes),
    });
    readActionResponse(response, 'saved');
    notifyDesktopProfilePhotoAccessChanged(accountId);
    return bytes;
  } catch (error) {
    if (error instanceof DesktopProfilePhotoError) throw error;
    const status = requestStatus(error);
    throw new DesktopProfilePhotoError(
      status === 401 ? 'Your desktop session expired. Sign in again to continue.' : 'The profile photo could not be saved.',
      status,
    );
  }
}

export async function removeDesktopProfilePhoto(accountId: string): Promise<void> {
  try {
    const response = await invoke<unknown>('desktop_remove_profile_photo', { accountId });
    readActionResponse(response, 'removed');
    notifyDesktopProfilePhotoAccessChanged(accountId);
  } catch (error) {
    if (error instanceof DesktopProfilePhotoError) throw error;
    const status = requestStatus(error);
    throw new DesktopProfilePhotoError(
      status === 401 ? 'Your desktop session expired. Sign in again to continue.' : 'The profile photo could not be removed.',
      status,
    );
  }
}

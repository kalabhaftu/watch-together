import { MAX_PROFILE_PHOTO_BYTES, MAX_PROFILE_PHOTO_DIMENSION } from '../../../../packages/contracts/profile-photos.js';
import { validateStaticPng } from '../images/static-png.js';

export { StaticPngError as ProfilePhotoPngError } from '../images/static-png.js';

export function validateProfilePhotoPng(bytes: Buffer): { width: number; height: number } {
  return validateStaticPng(bytes, { maxBytes: MAX_PROFILE_PHOTO_BYTES, maxDimension: MAX_PROFILE_PHOTO_DIMENSION });
}

export function isProfilePhotoSizeAllowed(sizeBytes: number): boolean {
  return Number.isSafeInteger(sizeBytes) && sizeBytes >= 57 && sizeBytes <= MAX_PROFILE_PHOTO_BYTES;
}

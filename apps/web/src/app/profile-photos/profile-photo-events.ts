export const PROFILE_PHOTO_CHANGED_EVENT = 'watch:profile-photo-changed';

export function notifyProfilePhotoChanged(userId: string): void {
  window.dispatchEvent(new CustomEvent(PROFILE_PHOTO_CHANGED_EVENT, { detail: { userId } }));
}

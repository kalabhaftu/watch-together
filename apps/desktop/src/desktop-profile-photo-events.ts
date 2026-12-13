export const DESKTOP_PROFILE_PHOTO_ACCESS_CHANGED_EVENT = 'watch:desktop-profile-photo-access-changed';

type ProfilePhotoChangedDetail = { userId?: unknown };

export function notifyDesktopProfilePhotoAccessChanged(userId: string): void {
  window.dispatchEvent(new CustomEvent<ProfilePhotoChangedDetail>(DESKTOP_PROFILE_PHOTO_ACCESS_CHANGED_EVENT, {
    detail: { userId: userId.toLowerCase() },
  }));
}

export function readDesktopProfilePhotoChangedUserId(event: Event): string | null {
  const detail = (event as CustomEvent<ProfilePhotoChangedDetail>).detail;
  return typeof detail?.userId === 'string' ? detail.userId.toLowerCase() : null;
}

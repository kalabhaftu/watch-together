import { useDesktopProfileAvatar } from './useDesktopProfileAvatar';

export function DesktopProfileAvatar({
  viewerId,
  targetId,
  initials,
  className = 'desktop-friend-avatar',
}: {
  viewerId: string;
  targetId: string;
  initials: string;
  className?: string;
}) {
  const photoUrl = useDesktopProfileAvatar(viewerId, targetId);
  return photoUrl
    ? <img className={`${className} desktop-profile-avatar-photo`} src={photoUrl} alt="" />
    : <span className={className} aria-hidden="true">{initials}</span>;
}

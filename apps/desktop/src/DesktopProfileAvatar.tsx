import { useDesktopProfileAvatar } from './useDesktopProfileAvatar';

export function DesktopProfileAvatar({
  viewerId,
  targetId,
  initials,
}: {
  viewerId: string;
  targetId: string;
  initials: string;
}) {
  const photoUrl = useDesktopProfileAvatar(viewerId, targetId);
  return photoUrl
    ? <img className="desktop-friend-avatar desktop-profile-avatar-photo" src={photoUrl} alt="" />
    : <span className="desktop-friend-avatar" aria-hidden="true">{initials}</span>;
}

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
  const [photoUrl, observeRef] = useDesktopProfileAvatar(viewerId, targetId);
  return (
    <span ref={observeRef} className={`${className} desktop-profile-avatar`} aria-hidden="true">
      {photoUrl ? <img src={photoUrl} alt="" /> : initials}
    </span>
  );
}

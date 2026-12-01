import { StarIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

export function DesktopRoomFavoriteButton({
  roomName,
  isFavorite,
  pending,
  onToggle,
}: {
  roomName: string;
  isFavorite: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  const label = isFavorite ? `Remove ${roomName} from favorites` : `Add ${roomName} to favorites`;
  return (
    <button
      className={`room-card-favorite${isFavorite ? ' room-card-favorite-active' : ''}`}
      type="button"
      aria-label={pending ? `Saving favorite for ${roomName}` : label}
      aria-pressed={isFavorite}
      title={label}
      disabled={pending}
      onClick={onToggle}
    >
      <HugeiconsIcon icon={StarIcon} size={18} color="currentColor" strokeWidth={1.5} aria-hidden="true" />
    </button>
  );
}

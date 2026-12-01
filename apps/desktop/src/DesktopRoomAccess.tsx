import type { RoomDetail } from './desktop-contracts';

type DesktopRoomAccessProps = {
  room: RoomDetail;
  pending: boolean;
  onSetLocked(locked: boolean): Promise<void>;
};

export function DesktopRoomAccess({ room, pending, onSetLocked }: DesktopRoomAccessProps) {
  const isOwner = room.role === 'owner';

  return (
    <article className="room-access-card">
      <div className="card-heading">
        <div><p className="eyebrow">Room access</p><h2>{room.locked ? 'Locked' : 'Open to invites'}</h2></div>
        <span className={`room-lock-indicator${room.locked ? ' is-locked' : ''}`} aria-hidden="true">{room.locked ? '●' : '○'}</span>
      </div>
      <p className="card-description">
        {room.locked
          ? 'New members cannot join while this room is locked. Current members keep access.'
          : 'Anyone with a valid invitation can join this private room.'}
      </p>
      {room.locked && <p className="room-access-note">Existing invitations can be used again after the room is unlocked.</p>}
      {isOwner && (
        <button
          className="secondary-button full-width"
          type="button"
          onClick={() => void onSetLocked(!room.locked)}
          disabled={pending}
          aria-pressed={room.locked}
        >
          {pending ? 'Saving room access…' : room.locked ? 'Unlock room' : 'Lock room'}
        </button>
      )}
    </article>
  );
}

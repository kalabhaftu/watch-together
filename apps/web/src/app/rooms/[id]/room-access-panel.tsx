'use client';

import { useState } from 'react';
import { updateRoomLock } from './room-lock-client';
import { useAutoDismiss } from './use-auto-dismiss';

type RoomLockState = { id: string; role: string; locked: boolean };

export function RoomAccessPanel({
  room,
  onUpdated,
}: {
  room: RoomLockState;
  onUpdated: (locked: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [hasError, setHasError] = useState(false);
  useAutoDismiss(feedback, () => setFeedback(''), 8_000);
  const isOwner = room.role.toLowerCase() === 'owner';

  async function toggleLock() {
    if (!isOwner || busy) return;
    setBusy(true);
    setFeedback('');
    setHasError(false);
    try {
      const updated = await updateRoomLock(room.id, !room.locked);
      onUpdated(updated.locked);
      setFeedback(updated.locked
        ? 'Room locked. Current members keep access; new invitations and joins are paused.'
        : 'Room unlocked. New invitations and joins are available again.');
    } catch (error) {
      setHasError(true);
      setFeedback(error instanceof Error && error.message ? error.message : 'Could not change room access. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="room-access" aria-labelledby="room-access-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-access-title">Room access</h3>
          <p>{room.locked
            ? 'Locked · current members keep access; invitations and new joins are paused.'
            : 'Open to invited members. You can pause new invitations and joins at any time.'}</p>
        </div>
        {isOwner ? (
          <button className={room.locked ? 'button-primary' : 'button-secondary'} type="button" onClick={() => void toggleLock()} disabled={busy}>
            {busy ? 'Saving…' : room.locked ? 'Unlock room' : 'Lock room'}
          </button>
        ) : null}
      </div>
      {feedback ? <p className={`room-access-message${hasError ? ' is-error' : ''}`} role={hasError ? 'alert' : 'status'} aria-live="polite">{feedback}</p> : null}
    </section>
  );
}

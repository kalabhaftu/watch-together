'use client';

import { useState, type FormEvent } from 'react';
import type { RoomSummary } from '../../room-contracts';
import { updateRoomCapacity } from './room-capacity-client';
import { useAutoDismiss } from './use-auto-dismiss';
import { isRoomCapacity, MIN_ROOM_CAPACITY, MAX_ROOM_CAPACITY } from '../../../../../../packages/contracts/room-capacity';

export function RoomCapacityPanel({
  room,
  onUpdated,
}: {
  room: Pick<RoomSummary, 'id' | 'role' | 'memberCount' | 'maxMembers'>;
  onUpdated: (maxMembers: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [maxMembers, setMaxMembers] = useState(String(room.maxMembers));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [hasError, setHasError] = useState(false);
  useAutoDismiss(feedback, () => setFeedback(''), 8_000);
  const isOwner = room.role.toLowerCase() === 'owner';
  const minimumCapacity = Math.max(MIN_ROOM_CAPACITY, room.memberCount);

  function cancel() {
    setMaxMembers(String(room.maxMembers));
    setFeedback('');
    setHasError(false);
    setEditing(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestedCapacity = /^\d+$/.test(maxMembers) ? Number(maxMembers) : Number.NaN;
    if (!isRoomCapacity(requestedCapacity) || requestedCapacity < minimumCapacity) {
      setHasError(true);
      setFeedback(`Choose a whole number from ${minimumCapacity} to ${MAX_ROOM_CAPACITY}.`);
      return;
    }

    setBusy(true);
    setFeedback('');
    setHasError(false);
    try {
      const updated = await updateRoomCapacity(room.id, requestedCapacity);
      onUpdated(updated.maxMembers);
      setMaxMembers(String(updated.maxMembers));
      setEditing(false);
      setFeedback('Participant limit updated.');
    } catch (error) {
      setHasError(true);
      setFeedback(error instanceof Error && error.message ? error.message : 'Could not update the participant limit. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="room-capacity" aria-labelledby="room-capacity-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-capacity-title">Participant limit</h3>
          <p>{room.memberCount} of {room.maxMembers} participants. The limit can be set from {minimumCapacity} to {MAX_ROOM_CAPACITY}, including current members.</p>
        </div>
        {isOwner && !editing ? (
          <button className="text-button" type="button" onClick={() => { setFeedback(''); setHasError(false); setEditing(true); }}>
            Edit limit
          </button>
        ) : null}
      </div>
      {editing ? (
        <form className="room-capacity-form" onSubmit={(event) => void save(event)}>
          <div className="form-field">
            <label htmlFor="roomCapacityLimit">Maximum participants <span>Whole number from {minimumCapacity} to {MAX_ROOM_CAPACITY}</span></label>
            <input
              id="roomCapacityLimit"
              type="number"
              inputMode="numeric"
              min={minimumCapacity}
              max={MAX_ROOM_CAPACITY}
              step={1}
              value={maxMembers}
              onChange={(event) => setMaxMembers(event.currentTarget.value)}
              required
            />
          </div>
          <div className="room-capacity-actions">
            <button className="button-primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save limit'}
            </button>
            <button className="button-secondary" type="button" onClick={cancel} disabled={busy}>Cancel</button>
          </div>
        </form>
      ) : null}
      {feedback ? <p className={`room-capacity-message${hasError ? ' is-error' : ''}`} role={hasError ? 'alert' : 'status'} aria-live="polite">{feedback}</p> : null}
    </section>
  );
}

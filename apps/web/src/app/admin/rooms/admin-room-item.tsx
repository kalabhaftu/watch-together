'use client';

import { useState, type FormEvent } from 'react';
import { readAdminRoomSuspensionInput, type AdminRoom } from '../../../../../../packages/contracts/admin-rooms';

export function AdminRoomItem({ room, disabled, updating, onChange }: {
  room: AdminRoom;
  disabled: boolean;
  updating: boolean;
  onChange(suspended: boolean, reason: string): Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const input = readAdminRoomSuspensionInput({ suspended: !room.suspended, reason });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !input) return;
    await onChange(input.suspended, input.reason);
    setConfirming(false);
    setReason('');
  }

  return (
    <li>
      <dl className="account-details">
        <div><dt>Room</dt><dd>{room.name}</dd></div>
        <div><dt>Room ID</dt><dd>{room.roomId}</dd></div>
        <div><dt>Owner ID</dt><dd>{room.ownerId}</dd></div>
        <div><dt>Members</dt><dd>{room.memberCount.toLocaleString()}</dd></div>
        <div><dt>Status</dt><dd>{room.suspended ? 'Suspended' : 'Active'}</dd></div>
      </dl>
      {confirming ? (
        <form onSubmit={(event) => void submit(event)}>
          <p>{room.suspended ? 'Restore new joins for this room?' : 'Suspend new joins for this room? Existing members remain.'}</p>
          <label>
            Audit reason
            <input value={reason} onChange={(event) => setReason(event.target.value)}
              minLength={8} maxLength={240} disabled={disabled} required />
          </label>
          <button className="button-secondary" type="submit" disabled={disabled || !input}>
            {updating ? 'Updating…' : room.suspended ? 'Restore joins' : 'Suspend new joins'}
          </button>{' '}
          <button className="button-secondary" type="button" disabled={disabled} onClick={() => {
            setConfirming(false); setReason('');
          }}>Cancel</button>
        </form>
      ) : (
        <button className="button-secondary" type="button" disabled={disabled} onClick={() => setConfirming(true)}>
          {room.suspended ? 'Restore joins' : 'Suspend new joins'}
        </button>
      )}
    </li>
  );
}

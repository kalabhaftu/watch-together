import { useState } from 'react';
import type { RoomDetail } from './desktop-contracts';
import { isValidDesktopRoomPassword } from './desktop-room-password-contract';

type DesktopRoomPasswordProps = {
  room: RoomDetail;
  disabled: boolean;
  onSave(password: string | null): Promise<boolean>;
};

export function DesktopRoomPassword({ room, disabled, onSave }: DesktopRoomPasswordProps) {
  const [password, setPassword] = useState('');
  const valid = isValidDesktopRoomPassword(password);

  async function savePassword(password: string | null) {
    if (disabled) return;
    if (await onSave(password)) setPassword('');
  }

  return (
    <article className="room-password-card">
      <div className="card-heading">
        <div><p className="eyebrow">Room security</p><h2>Password protection</h2></div>
      </div>
      <p className="card-description">
        {room.passwordProtected
          ? 'Guests need the password as well as a valid invitation to join.'
          : 'Add a password that guests must enter after opening a valid invitation.'}
      </p>
      <form className="room-password-form" onSubmit={(event) => { event.preventDefault(); if (valid && !disabled) void savePassword(password); }}>
        <label className="field-label" htmlFor={`desktop-room-password-${room.id}`}>{room.passwordProtected ? 'Set a new password' : 'Room password'}</label>
        <input
          id={`desktop-room-password-${room.id}`}
          type="password"
          autoComplete="off"
          required
          value={password}
          onChange={(event) => setPassword(Array.from(event.currentTarget.value).slice(0, 128).join(''))}
          aria-describedby={`desktop-room-password-hint-${room.id}`}
        />
        <p id={`desktop-room-password-hint-${room.id}`} className="field-hint">Use 8–128 characters. Existing members keep access.</p>
        <button className="secondary-button full-width" type="submit" disabled={disabled || !valid}>
          {disabled ? 'Saving…' : room.passwordProtected ? 'Change password' : 'Set password'}
        </button>
      </form>
      {room.passwordProtected ? (
        <button className="text-button room-password-remove" type="button" disabled={disabled} onClick={() => void savePassword(null)}>
          Remove password
        </button>
      ) : null}
    </article>
  );
}

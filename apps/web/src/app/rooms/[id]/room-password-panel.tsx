'use client';

import { useState, type FormEvent } from 'react';
import type { RoomSummary } from '../../room-contracts';
import { ROOM_PASSWORD_MAX_CODE_POINTS, ROOM_PASSWORD_MIN_CODE_POINTS, isValidRoomPassword } from '../room-password-policy';
import { updateRoomPassword } from './room-password-client';
import { useAutoDismiss } from './use-auto-dismiss';

export function RoomPasswordPanel({
  room,
  onUpdated,
}: {
  room: Pick<RoomSummary, 'id' | 'role' | 'passwordProtected'>;
  onUpdated: (passwordProtected: boolean) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [hasError, setHasError] = useState(false);
  useAutoDismiss(feedback, () => setFeedback(''), 8_000);
  const isOwner = room.role.toLowerCase() === 'owner';

  function cancel() {
    setPassword('');
    setFeedback('');
    setHasError(false);
    setEditing(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidRoomPassword(password)) {
      setHasError(true);
      setFeedback(`Use ${ROOM_PASSWORD_MIN_CODE_POINTS} to ${ROOM_PASSWORD_MAX_CODE_POINTS} characters for the room password.`);
      return;
    }
    await update(password);
  }

  async function remove() {
    await update(null);
  }

  async function update(value: string | null) {
    setBusy(true);
    setFeedback('');
    setHasError(false);
    try {
      const result = await updateRoomPassword(room.id, value);
      onUpdated(result.passwordProtected);
      setPassword('');
      setEditing(false);
      setFeedback(value === null ? 'Room password removed.' : 'Room password updated.');
    } catch (error) {
      setHasError(true);
      setFeedback(error instanceof Error && error.message ? error.message : 'Could not update the room password. Try again.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  }

  return (
    <section className="room-password-settings" aria-labelledby="room-password-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-password-title">Room password</h3>
          <p>{room.passwordProtected ? 'New members need a password to join. Current members keep access.' : 'Anyone with a valid invitation can join.'}</p>
        </div>
        {isOwner && !editing ? (
          <button className="text-button" type="button" onClick={() => { setFeedback(''); setHasError(false); setEditing(true); }}>
            {room.passwordProtected ? 'Change password' : 'Set password'}
          </button>
        ) : null}
      </div>
      {editing ? (
        <form className="room-password-form" onSubmit={(event) => void save(event)}>
          <div className="form-field">
            <label htmlFor="roomPasswordValue">
              {room.passwordProtected ? 'New password' : 'Password'}
              <span>Use 8 to 128 characters. The password is sent only when saved and is never shown again.</span>
            </label>
            <input
              id="roomPasswordValue"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
              maxLength={256}
              required
              disabled={busy}
            />
          </div>
          <div className="room-password-actions">
            <button className="button-primary" type="submit" disabled={busy}>
              {busy ? 'Saving…' : room.passwordProtected ? 'Save new password' : 'Set password'}
            </button>
            {room.passwordProtected ? (
              <button className="button-secondary" type="button" onClick={() => void remove()} disabled={busy}>
                Remove password
              </button>
            ) : null}
            <button className="button-secondary" type="button" onClick={cancel} disabled={busy}>Cancel</button>
          </div>
        </form>
      ) : null}
      {feedback ? <p className={`room-password-message${hasError ? ' is-error' : ''}`} role={hasError ? 'alert' : 'status'} aria-live="polite">{feedback}</p> : null}
    </section>
  );
}

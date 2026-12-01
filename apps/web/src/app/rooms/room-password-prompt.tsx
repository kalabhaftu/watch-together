'use client';

import { useState, type FormEvent } from 'react';
import { isValidRoomPassword, ROOM_PASSWORD_INVALID_MESSAGE } from './room-password-policy';

export function RoomPasswordPrompt({
  id,
  busy,
  feedback,
  onSubmit,
}: {
  id: string;
  busy: boolean;
  feedback?: string;
  onSubmit: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [validationMessage, setValidationMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidRoomPassword(password)) {
      setValidationMessage('Enter a room password with 8 to 128 characters.');
      return;
    }
    setValidationMessage('');
    try {
      await onSubmit(password);
    } finally {
      setPassword('');
    }
  }

  const message = validationMessage || feedback || '';
  const hasError = Boolean(message);

  return (
    <form className="room-password-prompt" onSubmit={(event) => void submit(event)}>
      <div className="form-field">
        <label htmlFor={id}>
          Room password
          <span>Enter the password shared by the room owner.</span>
        </label>
        <input
          id={id}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => { setPassword(event.currentTarget.value); setValidationMessage(''); }}
          maxLength={256}
          required
          disabled={busy}
          aria-describedby={message ? `${id}-message` : undefined}
        />
      </div>
      <div className="room-password-prompt-actions">
        <button className="button-primary" type="submit" disabled={busy || password.length === 0}>
          {busy ? 'Joining…' : 'Join room'}
        </button>
      </div>
      {message ? (
        <p className="room-password-message is-error" id={`${id}-message`} role="alert" aria-live="polite">
          {message === ROOM_PASSWORD_INVALID_MESSAGE ? 'That password is required or incorrect. Try again.' : message}
        </p>
      ) : null}
    </form>
  );
}

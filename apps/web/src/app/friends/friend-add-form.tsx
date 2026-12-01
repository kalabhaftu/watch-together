'use client';

import { useState, type FormEvent } from 'react';
import styles from './friends-panel.module.css';

const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;

export function FriendAddForm({
  disabled,
  sending,
  onAdd,
  onValidationError,
}: {
  disabled: boolean;
  sending: boolean;
  onAdd: (username: string) => Promise<boolean>;
  onValidationError: (message: string) => void;
}) {
  const [username, setUsername] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = username.trim().replace(/^@/, '').toLowerCase();
    if (!USERNAME_PATTERN.test(normalized)) {
      onValidationError('Enter a username with 3 to 24 lowercase letters, numbers, or underscores.');
      return;
    }
    if (await onAdd(normalized)) setUsername('');
  }

  return (
    <form className={styles.addForm} onSubmit={(event) => void submit(event)}>
      <label htmlFor="friendUsername">Add by username</label>
      <p>Enter the exact username they use on Watch.</p>
      <div className={styles.addControls}>
        <div className={styles.usernameField}>
          <span aria-hidden="true">@</span>
          <input
            id="friendUsername"
            name="username"
            autoComplete="off"
            maxLength={25}
            value={username}
            onChange={(event) => setUsername(event.currentTarget.value)}
            placeholder="username"
            aria-describedby="friend-username-hint"
          />
        </div>
        <button className="button-primary" type="submit" disabled={disabled}>
          {sending ? 'Sending…' : 'Send request'}
        </button>
      </div>
      <span id="friend-username-hint" className={`field-hint ${styles.usernameHint}`}>
        3–24 lowercase letters, numbers, or underscores.
      </span>
    </form>
  );
}

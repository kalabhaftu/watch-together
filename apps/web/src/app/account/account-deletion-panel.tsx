'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useAccountDeletion } from './use-account-deletion';

type AccountDeletionPanelProps = {
  accountId: string;
  onSessionExpired(): void;
  onDeleted(localDataCleared: boolean): void;
};

export function AccountDeletionPanel({ accountId, onSessionExpired, onDeleted }: AccountDeletionPanelProps) {
  const deletion = useAccountDeletion(onSessionExpired, onDeleted);
  const [confirmation, setConfirmation] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deletion.deleting || confirmation !== 'DELETE') return;
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get('currentPassword') ?? '');
    if (!currentPassword) return;
    void deletion.remove(currentPassword, accountId);
  }

  return (
    <section className="account-deletion-panel" aria-labelledby="account-deletion-title" aria-busy={deletion.deleting}>
      <header className="account-deletion-heading">
        <div>
          <p className="eyebrow">Permanent action</p>
          <h2 id="account-deletion-title">Delete account</h2>
        </div>
      </header>
      <p className="account-deletion-description">
        Your private media files, watch history, personal watchlist, notifications, and sign-in sessions will be removed. Your profile will be anonymized.
        You will leave every room and lose access to this account.
      </p>
      <div className="account-deletion-history-note">
        <strong>Shared history stays.</strong> Your authored direct and room messages remain visible under “Deleted account.”
        Shared room activity, pins, queues, watchlists, friendships, and blocks remain. Private account data is removed.
      </div>
      <div className="account-deletion-room-guidance">
        <p className="account-deletion-room-note">
          Transfer ownership of every room you own before continuing. Choose a current member as the new owner; if a room has no other members, invite someone first. The request will be blocked until every room has another owner.
        </p>
        <Link className="button-secondary" href="/rooms">Manage rooms and transfer ownership</Link>
      </div>
      <p className="account-deletion-room-note">
        Unsent offline message drafts on other devices cannot be erased remotely and will not send after deletion.
      </p>
      <form className="account-deletion-form" onSubmit={submit}>
        <div className="form-field">
          <label htmlFor="delete-account-password">Current password</label>
          <input
            id="delete-account-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            maxLength={1024}
            required
          />
        </div>
        <div className="form-field">
          <label htmlFor="delete-account-confirmation">Type DELETE to confirm</label>
          <input
            id="delete-account-confirmation"
            name="confirmation"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={6}
            value={confirmation}
            onChange={(event) => setConfirmation(event.currentTarget.value)}
            aria-describedby="delete-account-confirmation-hint"
            required
          />
          <span className="field-hint" id="delete-account-confirmation-hint">Use the exact uppercase word shown.</span>
        </div>
        {deletion.error ? <p className="form-message form-message-error" role="alert">{deletion.error}</p> : null}
        <button
          className="account-deletion-button"
          type="submit"
          disabled={deletion.deleting || confirmation !== 'DELETE'}
        >
          {deletion.deleting ? 'Deleting account…' : 'Permanently delete account'}
        </button>
      </form>
    </section>
  );
}

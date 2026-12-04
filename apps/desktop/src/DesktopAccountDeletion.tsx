import { useState, type FormEvent } from 'react';
import { useDesktopAccountDeletion } from './useDesktopAccountDeletion';
import './styles/account-deletion.css';

type DesktopAccountDeletionProps = {
  accountId: string;
  onDeleted(localDataCleared: boolean): void;
};

export function DesktopAccountDeletion({ accountId, onDeleted }: DesktopAccountDeletionProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const state = useDesktopAccountDeletion({ accountId, onDeleted });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation !== 'DELETE' || currentPassword.length === 0 || state.deleting) return;
    void state.deleteAccount(currentPassword);
  }

  return (
    <section
      className="desktop-account-deletion"
      aria-labelledby="desktop-account-deletion-title"
      aria-busy={state.deleting}
    >
      <header className="desktop-account-deletion-heading">
        <div>
          <p className="eyebrow">Account</p>
          <h3 id="desktop-account-deletion-title">Delete account</h3>
        </div>
      </header>
      <div className="desktop-account-deletion-warning">
        <p>Deleting your account anonymizes your profile and removes your private uploaded media and other personal account data. You will leave all rooms.</p>
        <p>Your authored direct and room messages, shared activity, pins, queues, watchlists, friendships, and blocks remain for other participants.</p>
        <p>Transfer ownership of every room you own before you continue. If you have already transferred them and still see this warning, refresh your rooms and try again.</p>
        <p>Drafts on other devices cannot be erased remotely. This device will clear its pending message queues after deletion.</p>
      </div>

      <form className="desktop-account-deletion-form" onSubmit={(event) => void submit(event)}>
        <label className="field-label" htmlFor="desktop-delete-current-password">Current password</label>
        <input
          id="desktop-delete-current-password"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          disabled={state.deleting}
          aria-describedby="desktop-delete-password-hint"
        />
        <p id="desktop-delete-password-hint" className="field-hint">Confirm your identity before deleting this account.</p>

        <label className="field-label" htmlFor="desktop-delete-confirmation">Type DELETE to confirm</label>
        <input
          id="desktop-delete-confirmation"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          value={confirmation}
          onChange={(event) => {
            setConfirmation(event.target.value);
            state.clearError();
          }}
          disabled={state.deleting}
          aria-describedby="desktop-delete-confirmation-hint"
        />
        <p id="desktop-delete-confirmation-hint" className="field-hint">Enter the exact uppercase word DELETE.</p>

        {state.error ? <p className="desktop-account-deletion-error" role="alert">{state.error}</p> : null}
        {state.deleting ? <p className="desktop-account-deletion-status" role="status">Deleting your account and clearing this device’s pending queues…</p> : null}

        <button
          className="desktop-account-deletion-button"
          type="submit"
          disabled={state.deleting || currentPassword.length === 0 || confirmation !== 'DELETE'}
        >
          {state.deleting ? 'Deleting account…' : 'Delete my account'}
        </button>
      </form>
    </section>
  );
}

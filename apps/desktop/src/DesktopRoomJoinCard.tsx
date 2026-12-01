import { useState, type FormEvent } from 'react';
import type { RoomSummary } from './desktop-contracts';
import { joinDesktopRoomInvite, readDesktopRoomInviteToken } from './desktop-room-invite-join';
import { isDesktopRoomPasswordFailure } from './desktop-room-password-contract';
import { DesktopRoomPasswordPrompt } from './DesktopRoomPasswordPrompt';

type DesktopRoomJoinCardProps = {
  disabled: boolean;
  onJoined(room: RoomSummary): void | Promise<void>;
};

function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The room invitation could not be accepted. Try again.';
}

export function DesktopRoomJoinCard({ disabled, onJoined }: DesktopRoomJoinCardProps) {
  const [inviteInput, setInviteInput] = useState('');
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(tokenValue: string, password?: string) {
    const token = readDesktopRoomInviteToken(tokenValue);
    if (!token) {
      setError('Enter a valid room invitation token or link.');
      return;
    }
    setPending(true);
    setError('');
    try {
      const room = await joinDesktopRoomInvite(token, password);
      setInviteInput('');
      setPasswordRequired(false);
      await onJoined(room);
    } catch (cause) {
      if (isDesktopRoomPasswordFailure(cause)) {
        setPasswordRequired(true);
        setError('Room password is required or incorrect.');
      } else {
        setError(errorMessage(cause));
      }
    } finally {
      setPending(false);
    }
  }

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!disabled && !pending) void submit(inviteInput);
  }

  return (
    <article className="action-card join-room-card">
      <div className="action-card-symbol join-symbol" aria-hidden="true">↗</div>
      <p className="eyebrow">Got an invite?</p>
      <h2>Join a room</h2>
      <p>Paste a room invite link or its 43 character token.</p>
      <form className="room-form" onSubmit={join}>
        <label className="field-label" htmlFor="invite-input">Invite link or token</label>
        <input
          id="invite-input"
          autoComplete="off"
          required
          maxLength={2_048}
          placeholder="https://…/join#invite=…"
          value={inviteInput}
          onChange={(event) => {
            setInviteInput(event.currentTarget.value);
            setPasswordRequired(false);
            setError('');
          }}
        />
        <button className="secondary-button full-width" type="submit" disabled={disabled || pending}>
          {pending ? 'Joining room…' : 'Join room'}
        </button>
      </form>
      {passwordRequired ? (
        <DesktopRoomPasswordPrompt
          inputId="desktop-join-room-password"
          disabled={disabled || pending}
          submitLabel={pending ? 'Checking password…' : 'Continue to room'}
          onSubmit={(password) => submit(inviteInput, password)}
        />
      ) : null}
      {error ? <p className="room-password-feedback room-password-error" role="alert">{error}</p> : null}
    </article>
  );
}

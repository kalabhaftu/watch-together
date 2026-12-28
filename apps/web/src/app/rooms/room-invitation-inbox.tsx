'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  acceptRoomInvitation,
  declineRoomInvitation,
  loadRoomInvitations,
  RoomInvitationRequestError,
} from './room-targeted-invitations-client';
import type { RoomInvitation } from './room-invitations-contract';
import { RoomPasswordPrompt } from './room-password-prompt';
import { ROOM_PASSWORD_INVALID_CODE, ROOM_PASSWORD_INVALID_MESSAGE } from './room-password-policy';
import { useAutoDismiss } from './[id]/use-auto-dismiss';

type InboxState = 'loading' | 'ready' | 'unavailable' | 'signed-out';

function formatInvitationDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : 'soon';
}

export function RoomInvitationInbox() {
  const router = useRouter();
  const [invitations, setInvitations] = useState<RoomInvitation[]>([]);
  const [state, setState] = useState<InboxState>('loading');
  const [action, setAction] = useState<string | null>(null);
  const [passwordPromptId, setPasswordPromptId] = useState<string | null>(null);
  const [passwordFeedback, setPasswordFeedback] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useAutoDismiss(state === 'ready' ? error : null, () => setError(''), 8_000);
  useAutoDismiss(notice, () => setNotice(''), 8_000);

  const refresh = useCallback(async () => {
    setState('loading');
    setError('');
    try {
      setInvitations(await loadRoomInvitations());
      setPasswordPromptId(null);
      setPasswordFeedback('');
      setState('ready');
    } catch (cause) {
      setInvitations([]);
      if (cause instanceof RoomInvitationRequestError && cause.status === 401) {
        setState('signed-out');
      } else {
        setState('unavailable');
        setError(cause instanceof RoomInvitationRequestError ? cause.message : 'Could not load room invitations.');
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function accept(id: string, password?: string) {
    const invitation = invitations.find((item) => item.id === id);
    if (invitation?.roomLocked) {
      setError('This room is locked. You can accept the invitation after the owner unlocks it.');
      return;
    }
    setAction(id);
    setError('');
    setNotice('');
    try {
      const room = await acceptRoomInvitation(id, password);
      setInvitations((current) => current.filter((invitation) => invitation.id !== id));
      setPasswordPromptId(null);
      setPasswordFeedback('');
      setNotice(`Joined ${room.name}. Opening the room…`);
      router.push(`/rooms/${encodeURIComponent(room.id)}`);
      router.refresh();
    } catch (cause) {
      if (cause instanceof RoomInvitationRequestError && cause.code === ROOM_PASSWORD_INVALID_CODE) {
        setPasswordPromptId(id);
        setPasswordFeedback(ROOM_PASSWORD_INVALID_MESSAGE);
        setError('');
      } else {
        setPasswordPromptId(null);
        setPasswordFeedback('');
        setError(
          cause instanceof RoomInvitationRequestError ? cause.message : 'Could not accept this room invitation. Try again.',
        );
      }
    } finally {
      setAction(null);
    }
  }

  async function decline(id: string) {
    setAction(id);
    setError('');
    setNotice('');
    try {
      await declineRoomInvitation(id);
      setInvitations((current) => current.filter((invitation) => invitation.id !== id));
      setNotice('Invitation declined.');
    } catch (cause) {
      setError(cause instanceof RoomInvitationRequestError ? cause.message : 'Could not decline this room invitation. Try again.');
    } finally {
      setAction(null);
    }
  }

  if (state === 'ready' && !invitations.length && !notice && !error) return null;

  return (
    <section
      className="room-invitation-inbox"
      aria-labelledby="room-invitation-inbox-title"
      aria-busy={state === 'loading' || action !== null}
    >
      <div className="room-invitation-heading">
        <div>
          <h2 id="room-invitation-inbox-title">Room invitations</h2>
        </div>
        <button
          className="text-button"
          type="button"
          onClick={() => void refresh()}
          disabled={state === 'loading' || action !== null}
        >
          {state === 'loading' ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      {state === 'loading' && invitations.length === 0 ? (
        <p className="room-invitation-state" role="status">
          Loading pending invitations…
        </p>
      ) : null}
      {state === 'signed-out' ? (
        <div className="room-invitation-state">
          <p>Sign in to view your room invitations.</p>
          <Link className="button-secondary" href={`/login?next=${encodeURIComponent('/rooms')}`}>
            Sign in
          </Link>
        </div>
      ) : null}
      {state === 'unavailable' ? (
        <div className="room-invitation-state" role="status">
          <p>{error || 'Room invitations are unavailable.'}</p>
          <button className="text-button" type="button" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      ) : null}
      {error && state === 'ready' ? (
        <p className="room-invitation-message is-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="room-invitation-message" role="status" aria-live="polite">
        {notice}
      </p>
      {state === 'ready' && invitations.length === 0 ? (
        <p className="room-invitation-empty">No pending room invitations.</p>
      ) : null}
      {invitations.length > 0 ? (
        <ul className="room-invitation-list">
          {invitations.map((invitation) => (
            <li key={invitation.id}>
              <span className="room-avatar" aria-hidden="true">
                {Array.from(invitation.roomName)[0]?.toUpperCase() ?? 'W'}
              </span>
              <div className="room-invitation-copy">
                <strong>{invitation.roomName}</strong>
                <span>
                  {invitation.inviter.displayName} (@{invitation.inviter.username}) invited you
                </span>
                <small>Expires {formatInvitationDate(invitation.expiresAt)}</small>
                {invitation.passwordProtected ? <small className="room-password-badge">Password required</small> : null}
                {invitation.roomLocked ? (
                  <small className="room-invitation-locked" role="status">
                    This room is locked. Accept after the owner unlocks it.
                  </small>
                ) : null}
                {(invitation.passwordProtected || passwordPromptId === invitation.id) && !invitation.roomLocked ? (
                  <div className="room-invitation-password">
                    <RoomPasswordPrompt
                      id={`roomInvitationPassword-${invitation.id}`}
                      busy={state === 'loading' || action !== null}
                      feedback={passwordPromptId === invitation.id ? passwordFeedback : undefined}
                      onSubmit={(password) => accept(invitation.id, password)}
                    />
                  </div>
                ) : null}
              </div>
              <span className="room-invitation-actions">
                {!invitation.passwordProtected && passwordPromptId !== invitation.id ? (
                  <button
                    className="button-primary"
                    type="button"
                    onClick={() => void accept(invitation.id)}
                    disabled={invitation.roomLocked || state === 'loading' || action !== null}
                  >
                    {action === invitation.id ? 'Joining…' : 'Accept'}
                  </button>
                ) : null}
                <button
                  className="text-button"
                  type="button"
                  onClick={() => void decline(invitation.id)}
                  disabled={state === 'loading' || action !== null}
                >
                  Decline
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

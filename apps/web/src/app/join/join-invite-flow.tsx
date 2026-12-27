'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { MeetingRoomIcon } from '@hugeicons/core-free-icons';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoginForm } from '../login/login-form';
import { GuestEntry } from '../login/guest-entry';
import { readRoomFromResponse } from '../room-contracts';
import { roomRequest, RoomRequestError } from '../room-request';
import { RoomPasswordPrompt } from '../rooms/room-password-prompt';
import { ROOM_PASSWORD_INVALID_CODE } from '../rooms/room-password-policy';
import { readGuestRoomId } from '../../../../../packages/contracts/room-guest';
import { readInviteInput, readInviteToken } from './invite-link';

type State = 'checking' | 'password' | 'joined' | 'missing' | 'invalid' | 'signed-out' | 'unavailable';
const invalidLink = 'Enter an invitation code or paste a valid Watch invitation link.';

export function JoinInviteFlow() {
  const router = useRouter();
  const started = useRef(false);
  const guestMode = useRef(false);
  const linkField = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>('checking');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [entryPending, setEntryPending] = useState<'guest' | 'login' | null>(null);

  const redeem = useCallback(async (token: string, password?: string, asGuest = false): Promise<void> => {
    guestMode.current = asGuest;
    setState('checking');
    setMessage('');
    try {
      const result = await roomRequest(asGuest ? '/api/room-guest/join' : '/api/rooms/join', 'POST', {
        token,
        ...(password === undefined ? {} : { password }),
      });
      const joinedRoom = asGuest ? readGuestRoomId(result) : readRoomFromResponse(result)?.id;
      if (!joinedRoom) throw new RoomRequestError('The room service returned an unexpected response.', 502);
      setRoomId(joinedRoom);
      setState('joined');
    } catch (error: unknown) {
      if (error instanceof RoomRequestError && error.code === ROOM_PASSWORD_INVALID_CODE) {
        setState('password');
        setMessage(error.message);
      } else if (asGuest && error instanceof RoomRequestError && [401, 404].includes(error.status)) {
        setState('signed-out');
        setMessage(error.message);
      } else if (error instanceof RoomRequestError && error.status === 401) {
        setState('signed-out');
      } else if (
        error instanceof RoomRequestError &&
        (error.status === 0 || error.status === 409 || error.status === 429 || error.status >= 500)
      ) {
        setState('unavailable');
        setMessage(error.message);
      } else {
        setState('invalid');
        setMessage('This invitation no longer works. Ask the host for a new link.');
      }
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const hash = window.location.hash;
    const token = readInviteToken(`/join${hash}`, window.location.origin);

    if (!token) {
      if (hash) setMessage(invalidLink);
      setState('missing');
      return;
    }

    setInviteToken(token);
    void redeem(token);
  }, [redeem]);

  useEffect(() => {
    if (state === 'joined' && roomId) {
      window.history.replaceState(null, '', '/join');
      router.replace((guestMode.current ? '/guest-room/' : '/rooms/') + encodeURIComponent(roomId));
      router.refresh();
    }
  }, [roomId, router, state]);

  if (state === 'checking' || state === 'joined') {
    return (
      <p className="auth-status" role="status" aria-live="polite">
        {state === 'joined' ? 'Room joined. Opening it…' : 'Checking invitation…'}
      </p>
    );
  }
  if (state === 'password' && inviteToken) {
    return (
      <div className="auth-result">
        <RoomPasswordPrompt
          id="inviteRoomPassword"
          busy={false}
          feedback={message}
          onSubmit={(password) => redeem(inviteToken, password, guestMode.current)}
        />
      </div>
    );
  }
  if (state === 'signed-out' && inviteToken) {
    return (
      <div className="auth-result">
        <h2>Watch this room</h2>
        <p>Join with this invitation, or use an account to chat, call and keep your rooms.</p>
        {message && <p role="status">{message}</p>}
        <GuestEntry
          primary
          label="Continue as guest"
          disabled={entryPending === 'login'}
          onPendingChange={(pending) => setEntryPending(pending ? 'guest' : null)}
          onStarted={() => void redeem(inviteToken)}
        />
        {!message && (
          <button type="button" className="button-secondary" disabled={entryPending !== null} onClick={() => void redeem(inviteToken, undefined, true)}>
            <HugeiconsIcon icon={MeetingRoomIcon} size={18} aria-hidden /> Watch with this link
          </button>
        )}
        <h2>Sign in with your account</h2>
        <LoginForm
          disabled={entryPending === 'guest'}
          onPendingChange={(pending) => setEntryPending(pending ? 'login' : null)}
          onSignedIn={() => void redeem(inviteToken)}
        />
      </div>
    );
  }
  if (state === 'unavailable' && inviteToken) {
    return (
      <div className="auth-result">
        <p role="alert">{message}</p>
        <button
          className="button-secondary"
          type="button"
          onClick={() => void redeem(inviteToken, undefined, guestMode.current)}
        >
          Try again
        </button>
      </div>
    );
  }
  return (
    <form
      className="auth-form"
      onSubmit={(event) => {
        event.preventDefault();
        const token = readInviteInput(linkField.current?.value ?? '', window.location.origin);
        if (!token) {
          setMessage(invalidLink);
          linkField.current?.focus();
          return;
        }
        window.history.replaceState(null, '', '/join#' + token);
        setInviteToken(token);
        void redeem(token);
      }}
    >
      <div className="form-field">
        <label htmlFor="invite-link">Invitation code</label>
        <input
          ref={linkField}
          id="invite-link"
          type="text"
          placeholder="Enter code or paste an invitation link"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={2048}
          aria-invalid={Boolean(message)}
          aria-describedby={message ? 'invite-error' : undefined}
          onChange={() => setMessage('')}
        />
        {message ? (
          <p className="form-message form-message-error" id="invite-error" role="alert">
            {message}
          </p>
        ) : null}
      </div>
      <button className="button-primary" type="submit">
        <HugeiconsIcon icon={MeetingRoomIcon} size={18} aria-hidden /> Join room
      </button>
    </form>
  );
}

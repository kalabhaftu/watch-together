'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { readRoomFromResponse } from '../room-contracts';
import { roomRequest, RoomRequestError } from '../room-request';

type State = 'checking' | 'joined' | 'missing' | 'invalid' | 'signed-out' | 'unavailable';
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function JoinInviteFlow() {
  const router = useRouter();
  const started = useRef(false);
  const [state, setState] = useState<State>('checking');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('invite');
    window.history.replaceState(null, '', '/join');

    if (!token || !INVITE_TOKEN_PATTERN.test(token)) {
      setState('missing');
      return;
    }

    void roomRequest('/api/rooms/join', 'POST', { token })
      .then((result) => {
        const room = readRoomFromResponse(result);
        if (!room) throw new RoomRequestError('The room service returned an unexpected response.', 502);
        setRoomId(room.id);
        setState('joined');
      })
      .catch((error: unknown) => {
        if (error instanceof RoomRequestError && error.status === 401) {
          setState('signed-out');
          setMessage('Sign in to redeem this invitation. The token has been removed from this page.');
        } else if (error instanceof RoomRequestError && error.status >= 500) {
          setState('unavailable');
          setMessage(error.message);
        } else {
          setState('invalid');
          setMessage('This invitation is invalid, expired, or has reached its use limit.');
        }
      });
  }, []);

  useEffect(() => {
    if (state === 'joined' && roomId) {
      router.replace(`/rooms/${encodeURIComponent(roomId)}`);
      router.refresh();
    }
  }, [roomId, router, state]);

  if (state === 'checking' || state === 'joined') {
    return <p className="auth-status" role="status" aria-live="polite">{state === 'joined' ? 'Room joined. Opening it…' : 'Checking invitation…'}</p>;
  }
  if (state === 'signed-out') {
    return (
      <div className="auth-result">
        <h2>Sign in to continue</h2>
        <p>{message}</p>
        <Link className="button-primary auth-action-link" href="/login?next=%2Frooms">Sign in</Link>
        <p className="fine-print">After signing in, open the original invitation link again.</p>
      </div>
    );
  }
  return (
    <div className="auth-result" role="status">
      <h2>{state === 'unavailable' ? 'Room service unavailable' : 'Invitation not available'}</h2>
      <p>{state === 'missing' ? 'This link is missing its invitation token.' : message}</p>
      {state === 'unavailable' ? <button className="button-secondary" type="button" onClick={() => window.location.reload()}>Try again</button> : null}
      {state === 'invalid' || state === 'missing' ? <Link className="button-secondary auth-action-link" href="/rooms">Go to rooms</Link> : null}
    </div>
  );
}

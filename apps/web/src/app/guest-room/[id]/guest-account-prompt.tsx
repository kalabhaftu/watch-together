'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthRequestError, authRequest } from '../../auth-client';
import { LoginForm } from '../../login/login-form';
import { readRoomFromResponse } from '../../room-contracts';
import { roomRequest, RoomRequestError } from '../../room-request';
import styles from './guest-account-prompt.module.css';

type Step = 'choice' | 'signin';

async function promoteGuestInvite(roomId: string): Promise<string> {
  const result = await roomRequest(`/api/room-guest/${roomId}/promote`, 'POST');
  const room = readRoomFromResponse(result);
  if (!room) throw new RoomRequestError('The room service returned an unexpected response.', 502);
  return room.id;
}

export function GuestAccountPrompt({ roomId, onClose }: { roomId: string; onClose(): void }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('choice');
  const [pending, setPending] = useState<'guest' | 'promote' | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState('');

  const busy = pending !== null || loginBusy;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onClose]);

  function finishPromotion(room: string) {
    router.replace(`/rooms/${encodeURIComponent(room)}`);
    router.refresh();
  }

  function promoteSignedInRoom() {
    setPending('promote');
    setError('');
    void promoteGuestInvite(roomId)
      .then(finishPromotion)
      .catch((cause: unknown) => {
        setPending(null);
        setError(
          cause instanceof RoomRequestError
            ? cause.message
            : 'Could not move this room into your account. Try again.',
        );
      });
  }

  function handleSignIn() {
    setSignedIn(true);
    promoteSignedInRoom();
  }

  async function continueAsGuest() {
    if (busy) return;
    setPending('guest');
    setError('');
    try {
      await authRequest('guest', 'POST');
      window.dispatchEvent(new Event('watch:viewer-change'));
      setPending('promote');
      const room = await promoteGuestInvite(roomId);
      finishPromotion(room);
    } catch (cause) {
      setPending(null);
      if (cause instanceof AuthRequestError && cause.status === 401) {
        setError('Your invitation expired. Ask the host for a new link.');
        return;
      }
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : 'Could not move this room into the guest account. Try again.',
      );
    }
  }

  return (
    <div className={styles.backdrop} role="presentation">
      <section className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="guest-account-prompt-title">
        <button
          className={styles.close}
          type="button"
          aria-label="Close and keep watching"
          disabled={busy}
          onClick={onClose}
        >
          Close
        </button>
        {step === 'choice' ? (
          <>
            <h2 id="guest-account-prompt-title">Chat and calls need an account</h2>
            <p>
              You&apos;re watching as an invitation guest. Continue with a temporary guest account to keep your seat and
              use chat, voice, screen sharing and playback controls, or sign in to an existing account.
            </p>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.actions}>
              <button
                className="button-primary"
                type="button"
                disabled={busy}
                onClick={() => void continueAsGuest()}
              >
                {pending === 'guest'
                  ? 'Starting guest account…'
                  : pending === 'promote'
                    ? 'Moving this room into your guest account…'
                    : 'Continue with a guest account'}
              </button>
              <button
                className="button-secondary"
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setStep('signin');
                }}
              >
                Sign in
              </button>
              <button className={styles.dismiss} type="button" disabled={busy} onClick={onClose}>
                Keep watching as an invitation guest
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="guest-account-prompt-title">Sign in to this room</h2>
            <p>After signing in, this invitation moves into your account so you keep the room seat.</p>
            {signedIn ? (
              <div className={styles.actions}>
                <p role="status">
                  {pending === 'promote'
                    ? 'Signed in. Moving this room into your account…'
                    : 'Signed in, but this room has not been moved into your account yet.'}
                </p>
                <button
                  className="button-primary"
                  type="button"
                  disabled={busy}
                  onClick={promoteSignedInRoom}
                >
                  Try moving this room again
                </button>
              </div>
            ) : (
              <LoginForm
                onSignedIn={handleSignIn}
                disabled={pending !== null}
                onPendingChange={setLoginBusy}
              />
            )}
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <div className={styles.actions}>
              <button
                className={styles.dismiss}
                type="button"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setSignedIn(false);
                  setStep('choice');
                }}
              >
                Back to account options
              </button>
              <button className={styles.dismiss} type="button" disabled={busy} onClick={onClose}>
                Keep watching as an invitation guest
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

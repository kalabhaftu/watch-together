'use client';

import { ResendVerification } from './resend-verification';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import { Tick02Icon } from '@hugeicons/core-free-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';

type VerifyState = 'checking' | 'verified' | 'invalid' | 'missing' | 'unavailable';

export function VerifyFlow() {
  const router = useRouter();
  const started = useRef(false);
  const [state, setState] = useState<VerifyState>('checking');
  const [message, setMessage] = useState('');

  const retryToken = useRef<string | null>(null);
  const verify = useCallback(
    (token: string) => {
      setState('checking');
      void authRequest('verify-email', 'POST', { token })
        .then(() => {
          setState('verified');
          retryToken.current = null;
          window.dispatchEvent(new Event('watch:viewer-change'));
          router.refresh();
        })
        .catch((error: unknown) => {
          if (
            error instanceof AuthRequestError &&
            (error.status === 0 || error.status === 429 || error.status >= 500)
          ) {
            setState('unavailable');
            setMessage(error.message);
          } else {
            retryToken.current = null;
            setState('invalid');
            setMessage('This verification link is invalid, expired, or already used.');
          }
        });
    },
    [router],
  );
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    window.history.replaceState(null, '', '/verify');

    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setState('missing');
      return;
    }

    retryToken.current = token;
    verify(token);
  }, [verify]);
  if (state === 'checking') {
    return (
      <p className="auth-status" role="status" aria-live="polite">
        Checking your verification link…
      </p>
    );
  }

  if (state === 'verified') {
    return (
      <div className="auth-result" role="status" aria-live="polite">
        <HugeiconsIcon icon={Tick02Icon} size={24} aria-hidden />
        <h2>Email verified</h2>

        <Link className="button-primary auth-action-link" href="/account">
          Go to your account
        </Link>
      </div>
    );
  }

  return (
    <div className="auth-result">
      <h2>
        {state === 'missing'
          ? 'Link not found'
          : state === 'unavailable'
            ? 'Service unavailable'
            : 'Could not verify email'}
      </h2>
      <p role="alert">{state === 'missing' ? 'Open the full link in your verification email.' : message}</p>
      {state === 'invalid' || state === 'missing' ? <ResendVerification /> : null}
      {state === 'unavailable' ? (
        <button
          className="button-secondary"
          type="button"
          onClick={() => retryToken.current && verify(retryToken.current)}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

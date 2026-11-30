'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';

type VerifyState = 'checking' | 'verified' | 'invalid' | 'missing' | 'unavailable';

export function VerifyFlow() {
  const router = useRouter();
  const started = useRef(false);
  const [state, setState] = useState<VerifyState>('checking');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    window.history.replaceState(null, '', '/verify');

    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setState('missing');
      return;
    }

    void authRequest('verify-email', 'POST', { token })
      .then(() => {
        setState('verified');
        setMessage('Your email is verified. Your account is ready.');
        router.refresh();
      })
      .catch((error: unknown) => {
        if (error instanceof AuthRequestError && error.status >= 500) {
          setState('unavailable');
          setMessage(error.message);
        } else {
          setState('invalid');
          setMessage('This verification link is invalid, expired, or already used.');
        }
      });
  }, [router]);

  if (state === 'checking') {
    return <p className="auth-status" role="status" aria-live="polite">Checking your verification link…</p>;
  }

  if (state === 'verified') {
    return (
      <div className="auth-result" role="status" aria-live="polite">
        <span className="result-mark" aria-hidden="true">✓</span>
        <h2>Email verified</h2>
        <p>{message}</p>
        <Link className="button-primary auth-action-link" href="/account">Go to your account</Link>
      </div>
    );
  }

  return (
    <div className="auth-result" role="alert">
      <h2>{state === 'missing' ? 'Link not found' : state === 'unavailable' ? 'Service unavailable' : 'Could not verify email'}</h2>
      <p>{state === 'missing' ? 'The link is missing its verification token.' : message}</p>
      {state === 'invalid' || state === 'missing' ? <Link className="button-secondary auth-action-link" href="/login">Request another email</Link> : null}
      {state === 'unavailable' ? <button className="button-secondary" type="button" onClick={() => window.location.reload()}>Try again</button> : null}
    </div>
  );
}

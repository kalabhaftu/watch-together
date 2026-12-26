'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';

type ConfirmationState = 'loading' | 'ready' | 'invalid' | 'complete';

export function EmailChangeConfirmation() {
  const [state, setState] = useState<ConfirmationState>('loading');
  const [token, setToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    window.history.replaceState(null, '', '/change-email');
    if (!token || !/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(token)) {
      setState('invalid');
      return;
    }
    setToken(token);
    setState('ready');
  }, []);

  async function confirm() {
    if (!token || saving) return;
    setSaving(true);
    setError('');
    try {
      await authRequest('confirm-email-change', 'POST', { token });
      setToken('');
      setState('complete');
      window.dispatchEvent(new Event('watch:viewer-change'));
    } catch (cause) {
      if (cause instanceof AuthRequestError && cause.status === 401) {
        setToken('');
        setState('invalid');
      } else {
        setError(cause instanceof AuthRequestError ? cause.message : 'Could not confirm the email change. Try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  if (state === 'loading') return <p className="auth-status" role="status">Loading confirmation…</p>;
  if (state === 'invalid') return (
    <div className="auth-result" role="alert">
      <h2>Invalid or expired link</h2>
      <p>Sign in to your account and request a new email change link.</p>
      <Link className="button-secondary auth-action-link" href="/account">Account settings</Link>
    </div>
  );
  if (state === 'complete') return (
    <div className="auth-result" role="status">
      <h2>Email updated</h2>
      <p>Sign in with your new email. All sessions for the changed account have been signed out.</p>
      <Link className="button-primary auth-action-link" href="/login">Sign in</Link>
    </div>
  );
  return (
    <div className="auth-result">
      <h2>Confirm your new email</h2>
      <p>Confirming updates the account email and signs out its sessions.</p>
      {error ? <p className="form-message form-message-error" role="alert">{error}</p> : null}
      <button className="button-primary" type="button" disabled={saving} onClick={() => void confirm()}>
        {saving ? 'Confirming…' : 'Confirm email change'}
      </button>
    </div>
  );
}

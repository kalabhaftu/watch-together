'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { AuthRequestError, authRequest } from '../auth-client';

type Submission = 'idle' | 'sending' | 'sent';

function safeLocalResetPath(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('resetUrl' in value) || typeof value.resetUrl !== 'string') {
    return null;
  }
  try {
    const link = new URL(value.resetUrl, window.location.origin);
    const token = new URLSearchParams(link.hash.slice(1)).get('token');
    if (
      link.origin !== window.location.origin || link.pathname !== '/reset-password' || link.search ||
      !token || !/^[A-Za-z0-9_-]{43}$/.test(token)
    ) return null;
    return `${link.pathname}#token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}

export function PasswordResetRequestForm() {
  const [submission, setSubmission] = useState<Submission>('idle');
  const [message, setMessage] = useState('');
  const [resetPath, setResetPath] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setResetPath(null);
    setSubmission('sending');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();

    try {
      const response = await authRequest('request-password-reset', 'POST', { email });
      setResetPath(safeLocalResetPath(response));
      setSubmission('sent');
    } catch (error) {
      setSubmission('idle');
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not send the request. Try again.');
    }
  }

  if (submission === 'sent') {
    return (
      <div className="auth-result" role="status" aria-live="polite">
        <span className="result-mark" aria-hidden="true">✓</span>
        <h2>Check your email</h2>
        <p>If the address is associated with an account, password reset instructions will arrive shortly.</p>
        {resetPath ? <a className="button-primary auth-action-link" href={resetPath}>Open local reset link</a> : null}
        <p className="fine-print">For your security, reset links expire and can only be used once.</p>
        <Link className="button-secondary auth-action-link" href="/login">Back to sign in</Link>
      </div>
    );
  }

  return (
    <form className="auth-form" onSubmit={submit} aria-describedby={message ? 'password-reset-request-message' : undefined}>
      <div className="form-field">
        <label htmlFor="reset-email">Email address</label>
        <input id="reset-email" name="email" type="email" autoComplete="email" maxLength={320} required />
        <span className="field-hint">We’ll send a one-time link if an account matches this address.</span>
      </div>
      {message ? <p className="form-message form-message-error" id="password-reset-request-message" role="alert">{message}</p> : null}
      <button className="button-primary" type="submit" disabled={submission === 'sending'}>
        {submission === 'sending' ? 'Sending request…' : 'Send reset link'}
      </button>
      <Link className="text-button" href="/login">Back to sign in</Link>
    </form>
  );
}

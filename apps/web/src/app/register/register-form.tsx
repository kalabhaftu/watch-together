'use client';
import { HugeiconsIcon } from '@hugeicons/react';
import { Mail01Icon } from '@hugeicons/core-free-icons';

import { useState, type FormEvent } from 'react';
import { PasswordInput } from '../login/password-input';
import { AuthRequestError, authRequest, readVerificationUrl } from '../auth-client';

type Submission = 'idle' | 'sending' | 'sent';

function safeLocalVerificationPath(value: string | null): string | null {
  if (!value) return null;
  try {
    const link = new URL(value, window.location.origin);
    if (link.origin !== window.location.origin || link.pathname !== '/verify' || link.search) return null;
    const token = new URLSearchParams(link.hash.slice(1)).get('token');
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    return `${link.pathname}#token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}

export function RegisterForm() {
  const [submission, setSubmission] = useState<Submission>('idle');
  const [message, setMessage] = useState('');
  const [verificationPath, setVerificationPath] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    setVerificationPath(null);

    const form = new FormData(event.currentTarget);
    const displayName = String(form.get('displayName') ?? '').trim();
    const username = String(form.get('username') ?? '')
      .trim()
      .toLowerCase();
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');
    const confirmation = String(form.get('confirmation') ?? '');

    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      setMessage('Choose a username with 3–24 letters, numbers, or underscores.');
      return;
    }
    if (displayName.length < 1 || displayName.length > 50) {
      event.currentTarget.querySelector<HTMLInputElement>('#displayName')?.focus();
      setMessage('Display name must be between 1 and 50 characters.');
      return;
    }
    if (new TextEncoder().encode(password).byteLength > 1024) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name=password]')?.focus();
      setMessage('Choose a shorter password. The limit is 1,024 bytes.');
      return;
    }
    if (password.length < 12) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name=password]')?.focus();
      setMessage('Use at least 12 characters for your password.');
      return;
    }
    if (password !== confirmation) {
      event.currentTarget.querySelector<HTMLInputElement>('input[name=confirmation]')?.focus();
      setMessage('Enter the same password in both fields.');
      return;
    }

    setSubmission('sending');
    try {
      const result = await authRequest('register', 'POST', { displayName, username, email, password });
      const link = safeLocalVerificationPath(readVerificationUrl(result));
      setVerificationPath(link);
      setSubmission('sent');
      setMessage('If this address is available, we’ll send you a verification link.');
    } catch (error) {
      setSubmission('idle');
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not create the account. Try again.');
    }
  }

  return submission === 'sent' ? (
    <div className="auth-result" role="status" aria-live="polite">
      <HugeiconsIcon icon={Mail01Icon} size={18} aria-hidden />
      <h2>{verificationPath ? 'Verify your email' : 'Check your email'}</h2>
      {!verificationPath && <p>{message}</p>}
      {verificationPath ? (
        <a className="button-primary auth-action-link" href={verificationPath}>
          Verify email locally
        </a>
      ) : null}
    </div>
  ) : (
    <form className="auth-form" onSubmit={submit} aria-describedby={message ? 'register-message' : undefined}>
      <div className="form-field">
        <label htmlFor="displayName">Display name</label>
        <input id="displayName" name="displayName" autoComplete="name" maxLength={50} required />
      </div>
      <div className="form-field">
        <label htmlFor="username">Username</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby="username-hint"
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9_]{3,24}"
          required
        />
        <span className="field-hint" id="username-hint">
          3–24 letters, numbers, or underscores.
        </span>
      </div>
      <div className="form-field">
        <label htmlFor="email">Email address</label>
        <input id="email" name="email" type="email" autoComplete="email" maxLength={320} required />
      </div>
      <div className="form-field">
        <label htmlFor="password">Password</label>
        <PasswordInput
          label="password"
          id="password"
          name="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          required
          aria-describedby="password-hint"
        />
        <span id="password-hint" className="field-hint">
          Use at least 12 characters.
        </span>
      </div>
      <div className="form-field">
        <label htmlFor="confirmation">Confirm password</label>
        <PasswordInput
          label="password confirmation"
          id="confirmation"
          name="confirmation"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          required
        />
      </div>
      {message ? (
        <p className="form-message form-message-error" id="register-message" role="alert">
          {message}
        </p>
      ) : null}
      <button className="button-primary" type="submit" disabled={submission === 'sending'}>
        {submission === 'sending' ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}

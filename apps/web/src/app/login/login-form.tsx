'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AuthRequestError, authRequest } from '../auth-client';

const returnPages = new Set([
  '/',
  '/account',
  '/discover',
  '/friends',
  '/join',
  '/media-library',
  '/messages',
  '/notifications',
  '/rooms',
  '/watch-history',
  '/watchlist',
]);

function safeNextPath(): string {
  const requested = new URLSearchParams(window.location.search).get('next');
  if (!requested) return '/account';
  try {
    const next = new URL(requested, window.location.origin);
    if (
      next.origin === window.location.origin &&
      (returnPages.has(next.pathname) || /^\/(?:rooms|media-library\/playback)\/[\w-]+$/.test(next.pathname))
    ) {
      return `${next.pathname}${next.search}`;
    }
  } catch {
    // Use the account page for invalid or external targets.
  }
  return '/account';
}

export function LoginForm({ onSignedIn }: { onSignedIn?: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState('');
  const [resendMessage, setResendMessage] = useState('');
  const [showResend, setShowResend] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const password = String(form.get('password') ?? '');

    try {
      await authRequest('login', 'POST', { email, password });
      if (onSignedIn) {
        onSignedIn();
        return;
      }
      router.replace(safeNextPath());
      router.refresh();
    } catch (error) {
      setMessage(error instanceof AuthRequestError ? error.message : 'Could not sign in. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResending(true);
    setResendMessage('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('resendEmail') ?? '').trim();
    try {
      await authRequest('resend-verification', 'POST', { email });
      setResendMessage('If the account needs verification, an email with next steps will arrive shortly.');
    } catch (error) {
      setResendMessage(error instanceof AuthRequestError ? error.message : 'Could not send the request. Try again.');
    } finally {
      setResending(false);
    }
  }

  return (
    <>
      <form className="auth-form" onSubmit={login} aria-describedby={message ? 'login-message' : undefined}>
        <div className="form-field">
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="email" maxLength={320} required />
        </div>
        <div className="form-field">
          <div className="label-row">
            <label htmlFor="password">Password</label>
            <Link className="text-button" href="/reset-password">
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={1024}
            required
          />
        </div>
        {message ? (
          <p className="form-message form-message-error" id="login-message" role="alert">
            {message}
          </p>
        ) : null}
        <button className="button-primary" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="auth-separator" />
      <p className="auth-secondary-copy">Didn’t receive a verification email?</p>
      <button
        className="text-button"
        type="button"
        onClick={() => {
          setShowResend((value) => !value);
          setResendMessage('');
        }}
      >
        {showResend ? 'Hide resend form' : 'Request another verification email'}
      </button>
      {showResend ? (
        <form className="resend-form" onSubmit={resend}>
          <label htmlFor="resendEmail">Email address</label>
          <input id="resendEmail" name="resendEmail" type="email" autoComplete="email" maxLength={320} required />
          {resendMessage ? (
            <p className="form-message" role="status">
              {resendMessage}
            </p>
          ) : null}
          <button className="button-secondary" type="submit" disabled={resending}>
            {resending ? 'Sending…' : 'Send request'}
          </button>
        </form>
      ) : null}
      {!onSignedIn ? (
        <p className="fine-print auth-footnote">
          <Link href="/join">Join with an invitation</Link>
        </p>
      ) : null}
    </>
  );
}
